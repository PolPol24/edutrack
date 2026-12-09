<?php
declare(strict_types=1);
require_once __DIR__.'/../session_auth.php';
require_once __DIR__.'/../attendance_rules.php';
require_once __DIR__.'/../offering_schedules.php';
require_once __DIR__.'/../room_constraints.php';
require_once __DIR__.'/../schedule_generator.php';
require_once __DIR__.'/../face_recognition.php';
$private=__DIR__.'/../attendance_local_config.php';
$localConfig=is_file($private)?require $private:[];
$localConfig['compreface_url']=getenv('EDUTRACK_COMPREFACE_URL')?:($localConfig['compreface_url']??'http://127.0.0.1:8000');
$localConfig['compreface_api_key']=getenv('EDUTRACK_COMPREFACE_API_KEY')?:($localConfig['compreface_api_key']??'');
function kiosk_authorize(array $body): void {
    global $localConfig;
    $hash=getenv('EDUTRACK_KIOSK_SECRET_HASH')?:($localConfig['kiosk_secret_hash']??'');
    if (!$hash) throw new RequestFailure(503,'Configure the kiosk secret hash on the local Atlas server first.');
    if (!password_verify((string)($body['configuration_key']??''),$hash)) throw new RequestFailure(403,'Invalid secret key. Kiosk configuration access denied.');
}
function is_local_network_ip(string $ip): bool {
    $ip = trim($ip);
    if ($ip === '') return false;
    if (str_starts_with(strtolower($ip), '::ffff:')) $ip = substr($ip, 7);
    if (in_array($ip, ['127.0.0.1', '::1'], true)) return true;
    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
        // Allow loopback (127.0.0.0/8) and RFC1918 / link-local private LAN ranges.
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false;
    }
    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) {
        $lower = strtolower($ip);
        return str_starts_with($lower, 'fc') || str_starts_with($lower, 'fd') || str_starts_with($lower, 'fe80:');
    }
    return false;
}
function local_device(): void {
    $remote = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    if (!is_local_network_ip($remote)) {
        throw new RequestFailure(403, 'Attendance kiosks must run on localhost or a local network device.');
    }
    $forwarded = trim((string)($_SERVER['HTTP_X_FORWARDED_FOR'] ?? ''));
    if ($forwarded !== '') {
        $clientIp = trim(explode(',', $forwarded)[0]);
        if ($clientIp !== '' && !is_local_network_ip($clientIp)) {
            throw new RequestFailure(403, 'Attendance kiosks must run on localhost or a local network device.');
        }
    }
}
function generate_room_kiosk_key(): string {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $max = strlen($alphabet) - 1;
    $key = '';
    for ($i = 0; $i < 12; $i++) {
        $key .= $alphabet[random_int(0, $max)];
    }
    return $key;
}
function find_room_by_kiosk_key(PDO $pdo, string $key): ?array {
    if (strlen($key) !== 12) return null;
    foreach ($pdo->query('SELECT * FROM rooms WHERE kiosk_key_hash IS NOT NULL') as $row) {
        if (password_verify($key, (string)$row['kiosk_key_hash'])) {
            return $row;
        }
    }
    return null;
}
function lock_attendance(PDO $pdo): void { $pdo->beginTransaction(); $pdo->query('SELECT lock_id FROM scheduling_lock WHERE lock_id=1 FOR UPDATE')->fetch(); }
function offering_meetings(PDO $pdo, array $offerings): array {
    if (!$offerings) return [];
    $ids=array_column($offerings,'offering_id'); $q=$pdo->prepare('SELECT * FROM class_meetings WHERE is_active=1 AND offering_id IN ('.implode(',',array_fill(0,count($ids),'?')).') ORDER BY day_of_week,start_time');
    $q->execute($ids);return $q->fetchAll();
}
function finalize_attendance(PDO $pdo): void {
    lock_attendance($pdo);
    $q=$pdo->query("SELECT s.session_id,cm.offering_id FROM attendance_sessions s JOIN class_meetings cm ON cm.meeting_id=s.meeting_id WHERE s.attendance_deadline<=NOW() AND s.absences_finalized_at IS NULL");
    foreach($q->fetchAll() as $row) {
        $pdo->prepare("INSERT IGNORE INTO attendance_records(session_id,student_user_id,attendance_status,verification_method) SELECT ?,student_user_id,'absent','system' FROM enrollments WHERE offering_id=? AND status='approved'")->execute([$row['session_id'],$row['offering_id']]);
        $pdo->prepare("UPDATE attendance_sessions SET session_status='closed',closed_at=COALESCE(closed_at,NOW()),absences_finalized_at=NOW() WHERE session_id=?")->execute([$row['session_id']]);
    }
    $pdo->commit();
}
function capture_images(array $body,bool $consent=false): array {
    if ($consent && ($body['face_consent']??false)!==true) throw new RequestFailure(422,'Confirm consent before enrolling face images.');
    $images=$body['face_images']??[];
    $mobileCamera=$consent && ($body['capture_mode']??'')==='mobile_camera';
    if(!is_array($images)||count($images)<3||count($images)>5||(!$mobileCamera && ($body['blink_confirmed']??false)!==true)) throw new RequestFailure(422,$mobileCamera?'Capture three clear face photos before enrolling.':'Center your face, blink when prompted, and capture three to five images.');
    if(!$mobileCamera && ((float)($body['face_real']??0)<.6||(float)($body['face_live']??0)<.6)) throw new RequestFailure(422,'Improve lighting and blink again to confirm liveness.');
    $result=[];
    foreach($images as $image) {
        if(!is_string($image)||!preg_match('~^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$~',$image,$m)) throw new RequestFailure(422,'Invalid face capture.');
        $bytes=base64_decode($m[2],true);$info=$bytes===false?false:getimagesizefromstring($bytes);
        if(!$info||strlen($bytes)>5*1024*1024||!in_array($info['mime'],['image/jpeg','image/png','image/webp'],true)) throw new RequestFailure(422,'Invalid image format.');
        $result[]=['bytes'=>$bytes,'mime'=>$info['mime']];
    } return $result;
}
function save_schedule(PDO $pdo,array $body): void {
    lock_attendance($pdo);$id=(int)($body['offering_id']??0);
    enrollment_settings($pdo);
    $all=current_offerings($pdo);$target=null;foreach($all as $o) if((int)$o['offering_id']===$id)$target=$o;
    if(!$target) throw new RequestFailure(404,'Choose an offering in the active semester.');
    $allocation=$target;$allocation['source_reference']=$target['source_reference']??'official checklist';
    $roomsByNumber=[];foreach(fetch_hydrated_rooms($pdo) as $r)$roomsByNumber[$r['room_number']]=$r;
    $rows=validate_weekly_schedule($body['meetings']??[],$allocation,$roomsByNumber);
    $name=trim((string)($body['instructor_name']??''));if($name===''||mb_strlen($name)>160) throw new RequestFailure(422,'Assign an instructor before publishing.');
    $meta=array_column($all,null,'offering_id');
    foreach(offering_meetings($pdo,$all) as $other) {
        $o=$meta[$other['offering_id']];if((int)$o['offering_id']===$id||!$o['schedule_published'])continue;
        foreach($rows as $row) {
            if($other['day_of_week']!==$row['day_of_week']||$other['start_time']>=$row['end_time']||$other['end_time']<=$row['start_time'])continue;
            if(strcasecmp($other['room'],$row['room'])===0)throw new RequestFailure(409,'Room conflict: another offering occupies this room.');
            $sharedNstp = is_nstp_course((string)$target['course_code']) && strcasecmp((string)$o['course_code'], (string)$target['course_code']) === 0;
            if(!$sharedNstp && strcasecmp(trim($o['instructor_name']??''),$name)===0)throw new RequestFailure(409,'Instructor conflict: this instructor already teaches at that time.');
            if($o['section_code']===$target['section_code'])throw new RequestFailure(409,'Section conflict: this section already attends another class.');
        }
    }
    $ids=$pdo->prepare('SELECT meeting_id FROM class_meetings WHERE offering_id=?');$ids->execute([$id]);$existing=array_map('intval',$ids->fetchAll(PDO::FETCH_COLUMN));$seen=[];
    foreach($rows as $row)if($row['meeting_id']) {if(!in_array($row['meeting_id'],$existing,true)||isset($seen[$row['meeting_id']]))throw new RequestFailure(422,'Invalid or duplicate meeting ID.');$seen[$row['meeting_id']]=true;}
    $pdo->prepare('UPDATE class_meetings SET is_active=0 WHERE offering_id=?')->execute([$id]);
    foreach($rows as $row) {
        $values=[$row['day_of_week'],$row['start_time'],$row['end_time'],$row['room'],$row['session_type']];
        if($row['meeting_id'])$pdo->prepare('UPDATE class_meetings SET day_of_week=?,start_time=?,end_time=?,room=?,session_type=?,is_active=1 WHERE meeting_id=?')->execute([...$values,$row['meeting_id']]);
        else $pdo->prepare('INSERT INTO class_meetings(day_of_week,start_time,end_time,room,session_type,offering_id) VALUES(?,?,?,?,?,?)')->execute([...$values,$id]);
    }
    $pdo->prepare('UPDATE course_offerings SET instructor_name=?,schedule_published=1 WHERE offering_id=?')->execute([$name,$id]);
    $pdo->prepare("UPDATE attendance_sessions s JOIN class_meetings cm ON cm.meeting_id=s.meeting_id SET s.session_status='closed',s.closed_at=NOW() WHERE cm.offering_id=? AND cm.is_active=0 AND s.session_status<>'closed'")->execute([$id]);
    $pdo->prepare("UPDATE attendance_sessions s JOIN class_meetings cm ON cm.meeting_id=s.meeting_id JOIN attendance_settings cfg ON cfg.setting_id=1 SET s.starts_at=TIMESTAMP(s.session_date,cm.start_time),s.ends_at=TIMESTAMP(s.session_date,cm.end_time),s.attendance_deadline=LEAST(TIMESTAMP(s.session_date,cm.end_time),DATE_ADD(TIMESTAMP(s.session_date,cm.start_time),INTERVAL cfg.attendance_window_minutes MINUTE)) WHERE cm.offering_id=? AND cm.is_active=1 AND s.session_date=CURDATE() AND s.session_status<>'closed'")->execute([$id]);
    $pdo->commit();
}
$pdo=null;
try {
    $pdo=rebuild_database();$pdo->exec("SET time_zone='+08:00'");
    $action=$_GET['action']??'';$method=$_SERVER['REQUEST_METHOD']??'GET';$body=($method==='GET'||($method==='DELETE'&&(int)($_SERVER['CONTENT_LENGTH']??0)===0&&stripos($_SERVER['CONTENT_TYPE']??'','application/json')===false))?[]:request_json();
    if($action==='kiosk_config') {
        if($method!=='POST')throw new RequestFailure(405,'Use POST for kiosk configuration.');local_device();
        $providedKey=trim((string)($body['configuration_key']??''));
        $matchedRoom=find_room_by_kiosk_key($pdo,$providedKey);
        if(!$matchedRoom) {
            throw new RequestFailure(403,'Invalid secret key. Enter a valid 12-character room secret key from Kiosk Management.');
        }
        $room=(string)$matchedRoom['room_number'];
        lock_attendance($pdo);
        $q=$pdo->prepare('SELECT kiosk_id, kiosk_name FROM attendance_kiosks WHERE room=?');$q->execute([$room]);$existing=$q->fetch();
        $id=$existing?(int)$existing['kiosk_id']:0;
        $defaultName=!empty($matchedRoom['room_name'])?mb_substr('Room '.$room.' - '.$matchedRoom['room_name'],0,120):('Room '.$room.' Kiosk');
        $name=trim((string)($body['kiosk_name']??($existing['kiosk_name']??$defaultName)));
        if($name===''||mb_strlen($name)>120)$name=$defaultName;
        $secret=bin2hex(random_bytes(32));
        if($id) {$pdo->prepare("UPDATE attendance_kiosks SET room=?,kiosk_name=?,secret_hash=?,kiosk_status='active' WHERE kiosk_id=?")->execute([$room,$name,hash('sha256',$secret),$id]);}
        else{$pdo->prepare("INSERT INTO attendance_kiosks(room,kiosk_name,secret_hash,kiosk_status,created_by_user_id) VALUES(?,?,?,'active',NULL)")->execute([$room,$name,hash('sha256',$secret)]);$id=(int)$pdo->lastInsertId();}
        $pdo->commit();respond(200,['kiosk_id'=>$id,'secret'=>$secret,'room'=>$room,'kiosk_name'=>$name]);
    }
    if($action==='kiosk_state') {
        if($method!=='POST')throw new RequestFailure(405,'Use POST.');local_device();
        $q=$pdo->prepare("SELECT * FROM attendance_kiosks WHERE kiosk_id=? AND kiosk_status='active'");$q->execute([(int)($body['kiosk_id']??0)]);$kiosk=$q->fetch();
        if(!$kiosk||!hash_equals($kiosk['secret_hash'],hash('sha256',(string)($body['secret']??''))))throw new RequestFailure(401,'Kiosk authorization failed. Enter the secret key to authorize this device again.');
        finalize_attendance($pdo);$now=new DateTimeImmutable('now',new DateTimeZone('Asia/Manila'));$meta=array_column(current_offerings($pdo),null,'offering_id');$live=null;$next=null;
        foreach(offering_meetings($pdo,array_values($meta)) as $m){if(!$meta[$m['offering_id']]['schedule_published']||$m['room']!==$kiosk['room']||$m['day_of_week']!==strtolower($now->format('l')))continue;if($m['start_time']<=$now->format('H:i:s')&&$m['end_time']>$now->format('H:i:s'))$live=$m;elseif($m['start_time']>$now->format('H:i:s')&&(!$next||$m['start_time']<$next['start_time']))$next=$m;}
        $payload=['server_time'=>$now->format(DATE_ATOM),'kiosk'=>['kiosk_name'=>$kiosk['kiosk_name'],'room'=>$kiosk['room']],'session'=>null,'next'=>$next?array_merge($meta[$next['offering_id']],['starts_at'=>$next['start_time']]):null];
        if(!$live)respond(200,$payload);
        $settings=$pdo->query('SELECT * FROM attendance_settings WHERE setting_id=1')->fetch();$date=$now->format('Y-m-d');$start=new DateTimeImmutable($date.' '.$live['start_time'],new DateTimeZone('Asia/Manila'));$end=new DateTimeImmutable($date.' '.$live['end_time'],new DateTimeZone('Asia/Manila'));$deadline=min($end,$start->modify('+'.(int)$settings['attendance_window_minutes'].' minutes'));
        lock_attendance($pdo);$pdo->prepare('INSERT IGNORE INTO attendance_sessions(meeting_id,kiosk_id,session_date,starts_at,ends_at,attendance_deadline,grace_minutes) VALUES(?,?,?,?,?,?,?)')->execute([$live['meeting_id'],$kiosk['kiosk_id'],$date,$start->format('Y-m-d H:i:s'),$end->format('Y-m-d H:i:s'),$deadline->format('Y-m-d H:i:s'),$settings['grace_minutes']]);
        $q=$pdo->prepare('SELECT * FROM attendance_sessions WHERE meeting_id=? AND session_date=?');$q->execute([$live['meeting_id'],$date]);$session=$q->fetch();$pdo->commit();$checkin=null;
        if(isset($body['face_images'])) {
            $images=capture_images($body);
            $q=$pdo->prepare("SELECT u.user_id,f.compreface_subject FROM enrollments e JOIN users u ON u.user_id=e.student_user_id AND u.account_status='active' JOIN compreface_student_faces f ON f.student_user_id=u.user_id AND f.template_status='active' WHERE e.offering_id=? AND e.status='approved'");$q->execute([$live['offering_id']]);$eligible=[];foreach($q->fetchAll() as $r)$eligible[$r['compreface_subject']]=(int)$r['user_id'];$best=null;$score=0;
            foreach($images as $image)foreach(face_recognition_provider()->recognize($image,array_keys($eligible)) as $match)if(isset($eligible[$match['subject']])&&$match['similarity']>$score){$best=$eligible[$match['subject']];$score=$match['similarity'];}
            if(!$best||$score<(float)$settings['face_similarity_threshold'])$checkin=['success'=>false,'message'=>'No matching enrolled student was found. Verify your face enrollment and classroom.'];
            else {
                lock_attendance($pdo);$time=new DateTimeImmutable('now',new DateTimeZone('Asia/Manila'));
                $q=$pdo->prepare("SELECT 1 FROM class_meetings cm JOIN course_offerings co ON co.offering_id=cm.offering_id JOIN enrollments e ON e.offering_id=co.offering_id AND e.student_user_id=? AND e.status='approved' JOIN attendance_kiosks k ON k.kiosk_id=? AND k.room=cm.room AND k.kiosk_status='active' JOIN compreface_student_faces f ON f.student_user_id=e.student_user_id AND f.template_status='active' WHERE cm.meeting_id=? AND cm.is_active=1 AND co.schedule_published=1 AND cm.day_of_week=? AND cm.start_time<=? AND cm.end_time>?");$q->execute([$best,$kiosk['kiosk_id'],$live['meeting_id'],strtolower($time->format('l')),$time->format('H:i:s'),$time->format('H:i:s')]);
                $fresh=$pdo->prepare('SELECT * FROM attendance_sessions WHERE session_id=? FOR UPDATE');$fresh->execute([$session['session_id']]);$current=$fresh->fetch();
                if(!$q->fetchColumn()||$current['session_status']!=='active'||$time->format('Y-m-d H:i:s')>=$current['attendance_deadline'])$checkin=['success'=>false,'message'=>'The room, enrollment, or check-in window changed. Please try again.'];
                else{$status=$time<=$start->modify('+'.(int)$session['grace_minutes'].' minutes')?'present':'late';$insert=$pdo->prepare("INSERT IGNORE INTO attendance_records(session_id,student_user_id,attendance_status,verification_method,checked_in_at) VALUES(?,?,?,'face',?)");$insert->execute([$session['session_id'],$best,$status,$time->format('Y-m-d H:i:s')]);$checkin=['success'=>$insert->rowCount()===1,'message'=>$insert->rowCount()===1?'Attendance marked '.$status.'.':'Attendance has already been recorded for this class.'];}
                $pdo->commit();
            }
        }
        $q=$pdo->prepare("SELECT COUNT(*) FROM attendance_records WHERE session_id=? AND attendance_status IN ('present','late')");$q->execute([$session['session_id']]);$payload['session']=array_merge($meta[$live['offering_id']],['session_id'=>(int)$session['session_id'],'status'=>$session['session_status'],'starts_at'=>$session['starts_at'],'ends_at'=>$session['ends_at'],'attendance_deadline'=>$session['attendance_deadline'],'checked_in'=>(int)$q->fetchColumn()]);$payload['checkin']=$checkin;respond(200,$payload);
    }
    $user=require_atlas_role(['admin','registrar','student']);$role=$user['role'];$userId=(int)$user['user_id'];
    if($action==='classroom_directory'||$action==='student_schedule') {
        if($method!=='GET')throw new RequestFailure(405,'Schedules are read-only here.');
        $offerings=current_offerings($pdo,$role==='student'?$userId:null);$byId=array_column($offerings,null,'offering_id');$rows=[];$seen=[];
        foreach(offering_meetings($pdo,$offerings) as $m)if($byId[$m['offering_id']]['schedule_published']){$rows[]=array_merge($byId[$m['offering_id']],$m);$seen[$m['offering_id']]=true;}
        foreach($offerings as $o)if(!isset($seen[$o['offering_id']]))$rows[]=array_merge($o,['day_of_week'=>null,'start_time'=>null,'end_time'=>null,'room'=>null,'session_type'=>null]);
        if($action==='classroom_directory')respond(200,['rooms'=>fetch_hydrated_rooms($pdo),'sessions'=>$rows]);
        $term=$pdo->query("SELECT CASE semester WHEN 1 THEN '1st semester' WHEN 2 THEN '2nd semester' ELSE 'Midyear' END AS term_name,CONCAT(academic_year_start,'-',academic_year_start+1) AS year_label FROM academic_settings WHERE settings_id=1 AND academic_year_start IS NOT NULL AND semester IS NOT NULL")->fetch();respond(200,['term'=>$term?:null,'meetings'=>$rows]);
    }
    if($action==='student_face') {
        if($role!=='student')throw new RequestFailure(403,'Student access required.');
        if(($user['request_status']??null)!==null&&$user['request_status']!=='approved')throw new RequestFailure(403,'Your student record must be approved by the registrar before you can enroll your face.');
        if($method==='GET'){$q=$pdo->prepare("SELECT template_status,created_at,consent_at,'CompreFace local' AS model_version FROM compreface_student_faces WHERE student_user_id=?");$q->execute([$userId]);respond(200,['enrollment'=>$q->fetch()?:null]);}
        if($method==='POST'){
            $q=$pdo->prepare('SELECT template_status FROM compreface_student_faces WHERE student_user_id=?');$q->execute([$userId]);$currentStatus=$q->fetchColumn();
            if($currentStatus==='active')throw new RequestFailure(409,'Your face profile is already enrolled. Ask an administrator to revoke it before re-enrolling.');
            $images=capture_images($body,true);$subject='atlas-student-'.$userId.'-'.bin2hex(random_bytes(8));face_recognition_provider()->enroll($subject,$images);
            $q=$pdo->prepare('SELECT compreface_subject FROM compreface_student_faces WHERE student_user_id=?');$q->execute([$userId]);$old=$q->fetchColumn();
            try{$pdo->prepare("INSERT INTO compreface_student_faces(student_user_id,compreface_subject,consent_at) VALUES(?,?,NOW()) ON DUPLICATE KEY UPDATE compreface_subject=VALUES(compreface_subject),template_status='active',consent_at=NOW()")->execute([$userId,$subject]);}
            catch(Throwable $e){face_recognition_provider()->remove($subject);throw $e;}
            if($old)face_recognition_provider()->remove($old);
            respond(200,['message'=>'Face enrollment saved.']);
        }
        if($method==='DELETE')throw new RequestFailure(403,'Only administrators can revoke a student face profile.');
        throw new RequestFailure(405,'Unsupported face enrollment action.');
    }
    if($action==='student_attendance'||$action==='registrar_attendance') {
        if($action==='registrar_attendance'&&!in_array($role,['admin','registrar'],true))throw new RequestFailure(403,'Staff access required.');
        if($method==='PATCH'&&$action==='registrar_attendance'){$reason=trim((string)($body['reason']??''));$status=$body['attendance_status']??'';if($reason===''||mb_strlen($reason)>500||!in_array($status,['present','late','absent','excused'],true))throw new RequestFailure(422,'Choose a status and provide a correction reason.');lock_attendance($pdo);$q=$pdo->prepare('SELECT attendance_status FROM attendance_records WHERE attendance_id=? FOR UPDATE');$q->execute([(int)($body['attendance_id']??0)]);$old=$q->fetchColumn();if(!$old)throw new RequestFailure(404,'Attendance record not found.');$pdo->prepare("UPDATE attendance_records SET attendance_status=?,verification_method='staff_verified',updated_at=NOW() WHERE attendance_id=?")->execute([$status,$body['attendance_id']]);$pdo->prepare('INSERT INTO attendance_audit_logs(attendance_id,actor_user_id,previous_status,new_status,reason) VALUES(?,?,?,?,?)')->execute([$body['attendance_id'],$userId,$old,$status,$reason]);$pdo->commit();respond(200,['message'=>'Correction saved and audited.']);}
        if($method!=='GET')throw new RequestFailure(405,'Attendance history is read-only.');finalize_attendance($pdo);
        $conditions=[];$params=[];if($role==='student'){$conditions[]='ar.student_user_id=?';$params[]=$userId;}
        foreach(['date_from'=>['s.session_date','>='],'date_to'=>['s.session_date','<='],'course_code'=>['c.course_code','='],'section_code'=>["CONCAT(p.program_code,'-',sec.year_level,sec.section_letter)",'='],'year_label'=>["CONCAT(t.academic_year_start,'-',t.academic_year_start+1)",'=']] as $key=>[$column,$operator])if(!empty($_GET[$key])){$conditions[]="$column $operator ?";$params[]=(string)$_GET[$key];}
        $where=$conditions?' WHERE '.implode(' AND ',$conditions):'';
        $q=$pdo->prepare("SELECT ar.*,s.session_date,c.course_code,c.course_name AS course_title,CONCAT(p.program_code,'-',sec.year_level,sec.section_letter) AS section_code,cm.room,cm.start_time,cm.end_time,u.full_name,u.student_number,CONCAT(t.academic_year_start,'-',t.academic_year_start+1) AS year_label FROM attendance_records ar JOIN attendance_sessions s ON s.session_id=ar.session_id JOIN class_meetings cm ON cm.meeting_id=s.meeting_id JOIN course_offerings co ON co.offering_id=cm.offering_id JOIN courses c ON c.course_id=co.course_id JOIN sections sec ON sec.section_id=co.section_id JOIN programs p ON p.program_id=sec.program_id JOIN users u ON u.user_id=ar.student_user_id JOIN academic_terms t ON t.term_id=co.term_id $where ORDER BY s.session_date DESC,cm.start_time DESC LIMIT 1000");$q->execute($params);$rows=$q->fetchAll();
        if($action==='student_attendance')respond(200,['records'=>$rows]);
        $summary=['total_enrolled'=>count($rows),'present_count'=>0,'late_count'=>0,'absent_count'=>0,'excused_count'=>0];foreach($rows as $r)$summary[$r['attendance_status'].'_count']++;
        respond(200,['records'=>$rows,'summaries'=>[$summary],'course_codes'=>array_values(array_unique(array_column($rows,'course_code'))),'section_codes'=>array_values(array_unique(array_column($rows,'section_code'))),'year_labels'=>array_values(array_unique(array_column($rows,'year_label'))),'offerings'=>array_values(array_map(fn($o)=>['course_code'=>$o['course_code'],'section_code'=>$o['section_code']],current_offerings($pdo)))]);
    }
    if(!in_array($role,['admin','registrar'],true))throw new RequestFailure(403,'Only administrators or registrars may manage schedules.');
    if($action==='offering_schedule'){if($method!=='POST')throw new RequestFailure(405,'Use POST to save a complete schedule.');save_schedule($pdo,$body);respond(200,['message'=>'Complete offering schedule published.']);}
    if($action==='generate_schedules'){
        if($method!=='POST')throw new RequestFailure(405,'Use POST to run automated schedule generation.');
        lock_attendance($pdo);enrollment_settings($pdo);
        $options=['include_published'=>!empty($body['include_published'])];
        if(isset($body['offering_ids'])&&is_array($body['offering_ids']))$options['offering_ids']=$body['offering_ids'];
        $generated=generate_offering_schedules($pdo,$options);
        $pdo->commit();
        $summary=$generated['summary'];
        $msg=sprintf('Automated scheduling complete: %d scheduled, %d unscheduled, %d skipped.',$summary['scheduled_count'],$summary['unscheduled_count'],$summary['skipped_count']);
        respond(200,array_merge(['message'=>$msg],$generated));
    }
    if($action==='attendance_admin'&&$method==='GET'){finalize_attendance($pdo);$o=current_offerings($pdo);$sessions=$pdo->query("SELECT s.*,k.room,c.course_code,c.course_name AS course_title,CONCAT(p.program_code,'-',sec.year_level,sec.section_letter) AS section_code,(SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id=s.session_id AND ar.attendance_status IN ('present','late')) AS checked_in FROM attendance_sessions s JOIN attendance_kiosks k ON k.kiosk_id=s.kiosk_id JOIN class_meetings cm ON cm.meeting_id=s.meeting_id JOIN course_offerings co ON co.offering_id=cm.offering_id JOIN courses c ON c.course_id=co.course_id JOIN sections sec ON sec.section_id=co.section_id JOIN programs p ON p.program_id=sec.program_id ORDER BY s.session_date DESC,s.starts_at DESC LIMIT 100")->fetchAll();$faceProfiles=$role==='admin'?$pdo->query("SELECT f.student_user_id,u.full_name,u.student_number,p.program_code,CONCAT(p.program_code,'-',sec.year_level,sec.section_letter) AS section_code,f.template_status,f.created_at,f.updated_at FROM compreface_student_faces f JOIN users u ON u.user_id=f.student_user_id LEFT JOIN programs p ON p.program_id=u.program_id LEFT JOIN student_sections ss ON ss.student_user_id=u.user_id LEFT JOIN sections sec ON sec.section_id=ss.section_id ORDER BY (f.template_status='active') DESC,u.full_name")->fetchAll():[];$kiosksSql=$role==='admin'?'SELECT k.kiosk_id,k.kiosk_name,k.room,k.kiosk_status,r.kiosk_secret_key FROM attendance_kiosks k LEFT JOIN rooms r ON r.room_number=k.room ORDER BY k.room':'SELECT kiosk_id,kiosk_name,room,kiosk_status FROM attendance_kiosks ORDER BY room';respond(200,['offerings'=>$o,'meetings'=>offering_meetings($pdo,$o),'rooms'=>fetch_hydrated_rooms($pdo),'programs'=>catalog_programs($pdo),'course_categories'=>ATLAS_ROOM_COURSE_CATEGORIES,'kiosks'=>$pdo->query($kiosksSql)->fetchAll(),'sessions'=>$sessions,'face_profiles'=>$faceProfiles,'settings'=>$pdo->query('SELECT * FROM attendance_settings WHERE setting_id=1')->fetch()]);}
    if($role!=='admin')throw new RequestFailure(403,'Only administrators may manage rooms, attendance rules, face profiles, or kiosks.');
    if($action==='admin_student_faces') {
        if($method!=='DELETE')throw new RequestFailure(405,'Use DELETE to revoke a student face profile.');
        $targetStudentId=filter_var($body['student_user_id']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if(!$targetStudentId)throw new RequestFailure(422,'Choose a student face profile to revoke.');
        $q=$pdo->prepare('SELECT compreface_subject,template_status FROM compreface_student_faces WHERE student_user_id=?');$q->execute([$targetStudentId]);$row=$q->fetch();
        if(!$row)throw new RequestFailure(404,'Student face profile not found.');
        if(!empty($row['compreface_subject'])) {
            try { face_recognition_provider()->remove((string)$row['compreface_subject']); }
            catch (FaceRecognitionUnavailableException $e) { error_log('Face server unavailable during admin revoke: '.$e->getMessage()); }
        }
        $pdo->prepare("UPDATE compreface_student_faces SET template_status='revoked',updated_at=NOW() WHERE student_user_id=?")->execute([$targetStudentId]);
        respond(200,['message'=>'Student face profile revoked. The student can now enroll their face again.']);
    }
    if($action==='rooms') {
        if($method==='GET')respond(200,['rooms'=>fetch_hydrated_rooms($pdo),'programs'=>catalog_programs($pdo),'course_categories'=>ATLAS_ROOM_COURSE_CATEGORIES]);lock_attendance($pdo);$id=(int)($body['room_id']??0);
        if($method==='DELETE'){
            $q=$pdo->prepare('SELECT room_number FROM rooms WHERE room_id=? FOR UPDATE');$q->execute([$id]);$roomNumber=$q->fetchColumn();
            if(!$roomNumber)throw new RequestFailure(404,'Room not found.');
            $activeUse=$pdo->prepare("SELECT EXISTS(SELECT 1 FROM class_meetings WHERE room=? AND is_active=1) OR EXISTS(SELECT 1 FROM attendance_kiosks WHERE room=? AND kiosk_status='active') OR EXISTS(SELECT 1 FROM attendance_sessions s JOIN class_meetings cm ON cm.meeting_id=s.meeting_id WHERE cm.room=?) OR EXISTS(SELECT 1 FROM attendance_sessions s JOIN attendance_kiosks k ON k.kiosk_id=s.kiosk_id WHERE k.room=?)");
            $activeUse->execute([$roomNumber,$roomNumber,$roomNumber,$roomNumber]);
            if($activeUse->fetchColumn())throw new RequestFailure(409,'This room is referenced by an active class schedule, active kiosk, or attendance history and cannot be deleted.');
            $pdo->prepare('DELETE FROM class_meetings WHERE room=? AND is_active=0')->execute([$roomNumber]);
            $pdo->prepare("DELETE FROM attendance_kiosks WHERE room=? AND kiosk_status<>'active'")->execute([$roomNumber]);
            $pdo->prepare('DELETE FROM rooms WHERE room_id=?')->execute([$id]);
            $pdo->commit();respond(200,['message'=>'Unused room deleted.']);
        }
        $roomName=trim((string)($body['room_name']??''));if(mb_strlen($roomName)>160)throw new RequestFailure(422,'Room name must be 160 characters or fewer.');
        $number=trim((string)($body['room_number']??''));if(!in_array($method,['POST','PATCH'],true)||$number===''||mb_strlen($number)>100||!is_bool($body['is_laboratory']??null))throw new RequestFailure(422,'Provide a room number and a laboratory Boolean.');
        [$allowedPrograms,$allowedCategories]=validate_room_constraints($pdo,$body['allowed_programs']??[],$body['allowed_course_categories']??[],$body['is_laboratory']);
        $programsJson=$allowedPrograms?json_encode($allowedPrograms,JSON_THROW_ON_ERROR):null;
        $categoriesJson=$allowedCategories?json_encode($allowedCategories,JSON_THROW_ON_ERROR):null;
        if($method==='POST')$pdo->prepare('INSERT INTO rooms(room_number,room_name,is_laboratory,allowed_programs,allowed_course_categories) VALUES(?,?,?,?,?)')->execute([$number,$roomName!==''?$roomName:null,(int)$body['is_laboratory'],$programsJson,$categoriesJson]);
        else{$q=$pdo->prepare('SELECT room_number FROM rooms WHERE room_id=?');$q->execute([$id]);$old=$q->fetchColumn();if(!$old)throw new RequestFailure(404,'Room not found.');if($old!==$number)kiosk_authorize($body);if(!$body['is_laboratory']){$q=$pdo->prepare("SELECT 1 FROM class_meetings cm JOIN course_offerings co ON co.offering_id=cm.offering_id WHERE cm.room=? AND cm.session_type='laboratory' AND cm.is_active=1 AND co.schedule_published=1 LIMIT 1");$q->execute([$old]);if($q->fetchColumn())throw new RequestFailure(409,'Move laboratory sessions before changing this laboratory to a lecture room.');}$hasPrograms=array_key_exists('allowed_programs',$body)?1:0;$hasCategories=array_key_exists('allowed_course_categories',$body)?1:0;$pdo->prepare('UPDATE rooms SET room_number=?,is_laboratory=?,room_name=IF(?,?,room_name),allowed_programs=IF(?,?,allowed_programs),allowed_course_categories=IF(?,?,allowed_course_categories) WHERE room_id=?')->execute([$number,(int)$body['is_laboratory'],array_key_exists('room_name',$body)?1:0,$roomName!==''?$roomName:null,$hasPrograms,$programsJson,$hasCategories,$categoriesJson,$id]);}
        $pdo->commit();respond(200,['message'=>'Room saved.']);
    }
    if($action==='room_kiosk_key') {
        if($method!=='POST')throw new RequestFailure(405,'Use POST to create a room secret key.');
        $roomId=filter_var($body['room_id']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if(!$roomId)throw new RequestFailure(422,'Choose a registered room.');
        $custom=trim((string)($body['secret_key']??''));
        if($custom!=='') {
            if(strlen($custom)!==12||!preg_match('/^[\x21-\x7E]{12}$/',$custom))throw new RequestFailure(422,'Secret key must be exactly 12 characters long (no spaces).');
            $plainKey=$custom;
        } else {
            $plainKey=generate_room_kiosk_key();
        }
        lock_attendance($pdo);
        $q=$pdo->prepare('SELECT room_number, room_name FROM rooms WHERE room_id=? FOR UPDATE');$q->execute([$roomId]);$roomRow=$q->fetch();
        if(!$roomRow)throw new RequestFailure(404,'Room not found.');
        $roomNumber=(string)$roomRow['room_number'];
        $hash=password_hash($plainKey,PASSWORD_DEFAULT);
        $pdo->prepare('UPDATE rooms SET kiosk_secret_key=?,kiosk_key_hash=?,kiosk_key_updated_at=NOW() WHERE room_id=?')->execute([$plainKey,$hash,$roomId]);
        $kioskLabel=!empty($roomRow['room_name'])?mb_substr('Room '.$roomNumber.' - '.$roomRow['room_name'],0,120):('Room '.$roomNumber.' Kiosk');
        $pdo->prepare("INSERT INTO attendance_kiosks (kiosk_name, room, secret_hash, kiosk_status, created_by_user_id) VALUES (?, ?, ?, 'active', NULL) ON DUPLICATE KEY UPDATE kiosk_status = 'active'")->execute([$kioskLabel,$roomNumber,hash('sha256',bin2hex(random_bytes(32)))]);
        $pdo->commit();
        respond(200,['room_id'=>(int)$roomId,'room_number'=>$roomNumber,'secret_key'=>$plainKey,'message'=>"12-character secret key saved for room {$roomNumber}."]);
    }
    if($action==='attendance_admin') {
        if($method==='POST'&&($body['type']??'')==='settings'){$g=filter_var($body['grace_minutes']??null,FILTER_VALIDATE_INT);$w=filter_var($body['attendance_window_minutes']??null,FILTER_VALIDATE_INT);$s=filter_var($body['face_similarity_threshold']??null,FILTER_VALIDATE_FLOAT);$q=filter_var($body['face_quality_threshold']??null,FILTER_VALIDATE_FLOAT);if($g===false||$g<0||$g>60||$w===false||$w<15||$w>480||$s===false||$s<.3||$s>.9||$q===false||$q<.4||$q>.95)throw new RequestFailure(422,'Use the allowed attendance rule ranges.');$pdo->prepare('UPDATE attendance_settings SET grace_minutes=?,attendance_window_minutes=?,face_similarity_threshold=?,face_quality_threshold=?,updated_by_user_id=? WHERE setting_id=1')->execute([$g,$w,$s,$q,$userId]);respond(200,['message'=>'Attendance rules saved.']);}
        if($method==='PATCH'&&!empty($body['kiosk_id'])){$action=$body['kiosk_action']??'';if(!in_array($action,['revoke','reissue'],true))throw new RequestFailure(422,'Choose a supported kiosk action.');if($action==='revoke')$pdo->prepare("UPDATE attendance_kiosks SET kiosk_status='revoked' WHERE kiosk_id=?")->execute([$body['kiosk_id']]);else$pdo->prepare("UPDATE attendance_kiosks SET kiosk_status='active',secret_hash=? WHERE kiosk_id=?")->execute([hash('sha256',bin2hex(random_bytes(32))),$body['kiosk_id']]);respond(200,['message'=>'Kiosk authorization updated.']);}
        if($method==='PATCH'){$status=$body['session_status']??'';if(!in_array($status,['active','paused','closed'],true))throw new RequestFailure(422,'Choose a valid attendance session status.');$pdo->prepare("UPDATE attendance_sessions SET session_status=?,closed_at=IF(?='closed',NOW(),NULL) WHERE session_id=? AND session_status<>'closed'")->execute([$status,$status,(int)($body['session_id']??0)]);respond(200,['message'=>'Attendance session updated.']);}
    }
    throw new RequestFailure(404,'Unknown attendance action.');
} catch(Throwable $error) {
    if($pdo?->inTransaction())$pdo->rollBack();
    if($error instanceof RequestFailure)respond($error->status,['error'=>$error->getMessage()]);
    if($error instanceof DomainException||$error instanceof FaceRecognitionQualityException)respond(422,['error'=>$error->getMessage()]);
    if($error instanceof FaceRecognitionUnavailableException)respond(503,['error'=>'The local CompreFace service is unavailable. Check its local URL and recognition API key.']);
    if($error instanceof PDOException&&$error->getCode()==='23000')respond(409,['error'=>'This record is already registered or is referenced by a class, kiosk, or attendance history.']);
    error_log($error->__toString());respond(500,['error'=>'Attendance is temporarily unavailable. Check the Atlas attendance setup and server log.']);
}
