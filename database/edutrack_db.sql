-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: 127.0.0.1    Database: edutrack_db
-- ------------------------------------------------------
-- Server version	10.4.32-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `academic_settings`
--

DROP TABLE IF EXISTS `academic_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `academic_settings` (
  `settings_id` tinyint(3) unsigned NOT NULL,
  `academic_year_start` smallint(5) unsigned DEFAULT NULL,
  `semester` tinyint(3) unsigned DEFAULT NULL,
  `updated_by_user_id` bigint(20) unsigned DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `course_enrollment_status` enum('closed','ongoing') NOT NULL DEFAULT 'ongoing',
  `admission_status` enum('closed','ongoing') NOT NULL DEFAULT 'ongoing',
  `grade_submission_open` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`settings_id`),
  KEY `updated_by_user_id` (`updated_by_user_id`),
  CONSTRAINT `academic_settings_ibfk_1` FOREIGN KEY (`updated_by_user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `CONSTRAINT_1` CHECK (`settings_id` = 1),
  CONSTRAINT `CONSTRAINT_2` CHECK (`academic_year_start` between 1900 and 9998),
  CONSTRAINT `chk_atlas_semester` CHECK (`semester` in (1,2,3))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `academic_settings`
--

LOCK TABLES `academic_settings` WRITE;
/*!40000 ALTER TABLE `academic_settings` DISABLE KEYS */;
INSERT INTO `academic_settings` VALUES (1,2024,1,3,'2026-12-08 05:50:08','ongoing','ongoing',0);
/*!40000 ALTER TABLE `academic_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `academic_terms`
--

DROP TABLE IF EXISTS `academic_terms`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `academic_terms` (
  `term_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `academic_year_start` smallint(5) unsigned NOT NULL,
  `semester` tinyint(3) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`term_id`),
  UNIQUE KEY `uq_atlas_term` (`academic_year_start`,`semester`),
  CONSTRAINT `CONSTRAINT_1` CHECK (`academic_year_start` between 1900 and 9998),
  CONSTRAINT `CONSTRAINT_2` CHECK (`semester` between 1 and 3)
) ENGINE=InnoDB AUTO_INCREMENT=249 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `academic_terms`
--

LOCK TABLES `academic_terms` WRITE;
/*!40000 ALTER TABLE `academic_terms` DISABLE KEYS */;
INSERT INTO `academic_terms` VALUES (1,2026,1,'2026-12-07 02:47:30'),(13,2026,2,'2026-12-07 07:20:10'),(60,2026,3,'2026-12-07 09:14:17'),(61,2027,1,'2026-12-07 09:17:13'),(117,2027,2,'2026-12-07 10:11:11'),(133,2025,3,'2026-12-08 02:11:07'),(189,2024,1,'2026-12-08 05:45:48'),(190,2024,3,'2026-12-08 05:49:59');
/*!40000 ALTER TABLE `academic_terms` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `academic_year_promotions`
--

DROP TABLE IF EXISTS `academic_year_promotions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `academic_year_promotions` (
  `outgoing_term_id` bigint(20) unsigned NOT NULL,
  `promoted_by_user_id` bigint(20) unsigned NOT NULL,
  `promoted_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`outgoing_term_id`),
  KEY `promoted_by_user_id` (`promoted_by_user_id`),
  CONSTRAINT `academic_year_promotions_ibfk_1` FOREIGN KEY (`outgoing_term_id`) REFERENCES `academic_terms` (`term_id`),
  CONSTRAINT `academic_year_promotions_ibfk_2` FOREIGN KEY (`promoted_by_user_id`) REFERENCES `users` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `academic_year_promotions`
--

LOCK TABLES `academic_year_promotions` WRITE;
/*!40000 ALTER TABLE `academic_year_promotions` DISABLE KEYS */;
INSERT INTO `academic_year_promotions` VALUES (60,3,'2026-12-07 09:32:54'),(133,3,'2026-12-08 02:11:39');
/*!40000 ALTER TABLE `academic_year_promotions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `attendance_audit_logs`
--

DROP TABLE IF EXISTS `attendance_audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `attendance_audit_logs` (
  `audit_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `attendance_id` bigint(20) unsigned NOT NULL,
  `actor_user_id` bigint(20) unsigned NOT NULL,
  `previous_status` enum('present','late','excused','absent') DEFAULT NULL,
  `new_status` enum('present','late','excused','absent') NOT NULL,
  `reason` varchar(500) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`audit_id`),
  KEY `ix_attendance_audit_record_created` (`attendance_id`,`created_at`),
  KEY `fk_attendance_audit_actor` (`actor_user_id`),
  CONSTRAINT `fk_attendance_audit_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_attendance_audit_record` FOREIGN KEY (`attendance_id`) REFERENCES `attendance_records` (`attendance_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `attendance_audit_logs`
--

LOCK TABLES `attendance_audit_logs` WRITE;
/*!40000 ALTER TABLE `attendance_audit_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `attendance_audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `attendance_kiosks`
--

DROP TABLE IF EXISTS `attendance_kiosks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `attendance_kiosks` (
  `kiosk_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `kiosk_name` varchar(120) NOT NULL,
  `room` varchar(100) NOT NULL,
  `secret_hash` char(64) NOT NULL,
  `kiosk_status` enum('active','revoked') NOT NULL DEFAULT 'active',
  `created_by_user_id` bigint(20) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`kiosk_id`),
  UNIQUE KEY `uq_attendance_kiosks_room` (`room`),
  KEY `ix_attendance_kiosks_status` (`kiosk_status`),
  KEY `fk_attendance_kiosks_creator` (`created_by_user_id`),
  CONSTRAINT `attendance_kiosks_ibfk_1` FOREIGN KEY (`room`) REFERENCES `rooms` (`room_number`) ON UPDATE CASCADE,
  CONSTRAINT `fk_attendance_kiosks_creator` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=62 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `attendance_kiosks`
--

LOCK TABLES `attendance_kiosks` WRITE;
/*!40000 ALTER TABLE `attendance_kiosks` DISABLE KEYS */;
INSERT INTO `attendance_kiosks` VALUES (5,'Room 111 Kiosk','111','983d56c1b45c9d0c566e560d9356036edb382c1098c72c857a316d40a3b0d2cc','active',NULL,'2026-12-09 11:44:48'),(6,'Room 112 Kiosk','112','42f81f4fc346be0413f564b63db55770f346b5c1a4d06dd0ac399281cba2ff2c','active',NULL,'2026-12-09 11:44:48'),(7,'Room 113 Kiosk','113','392cd5d8e274a89e48e5b2f97aef1f4cf3b1a7c5857a6e00cf969be2d5e864c3','active',NULL,'2026-12-09 11:44:48'),(8,'Room 114 Kiosk','114','9f13877f8b338e59452208fd3cbf572e1caf38d92fcf379d8afe0b4287fe6d55','active',NULL,'2026-12-09 11:44:48'),(9,'Room 115 Kiosk','115','c85d7c8da8b6342879d809511feec2bf11b3fab61c9c91c6f6bfcc6f02f2dc3f','active',NULL,'2026-12-09 11:44:48'),(10,'Room 121 Kiosk','121','670fbca6c12624008263d13ce044c5f49507218812b65368e9814eebe4e7764d','active',NULL,'2026-12-09 11:44:48'),(11,'Room 122 Kiosk','122','c2f2e45aef84c177ed2d203fbba8821def94ae0ea016997b5985e7b2ae98c3fd','active',NULL,'2026-12-09 11:44:48'),(12,'Room 123 Kiosk','123','642b387933cb857e3ffec9dabe4944f106c3a7537436f6ed48d290520f3f922a','active',NULL,'2026-12-09 11:44:48'),(13,'Room 124 Kiosk','124','d4d94de6081a273840eec58948e78a87a39f5799b5bfcfaf2573a394c36a96f9','active',NULL,'2026-12-09 11:44:48'),(14,'Room 125 Kiosk','125','80cc166efe80dafc8a35b49999c3be751c1a1759b4652595a07c0c527d12e861','active',NULL,'2026-12-09 11:44:48'),(15,'Room 211 Kiosk','211','34c9aca4ca64654e22c01a42d0cec2879d7911dcbde5b1a64bc85b47799e8cb0','active',NULL,'2026-12-09 11:44:48'),(16,'Room 212 Kiosk','212','19040f43569853ef92665b3a0955ad5280e920cfc28824d8958673a761f2e4ff','active',NULL,'2026-12-09 11:44:48'),(17,'Room 213 - Science Laboratory','213','f3076a0dc279db5f4192a726e5d087e1a8dcdfe3e08f40574ba64081404092f1','active',NULL,'2026-12-09 11:44:48'),(18,'Room 214 - Science Laboratory','214','f2bfafdf5901be5864640c6980472fa4ce273174786a280fb952737d066e00df','active',NULL,'2026-12-09 11:44:48'),(19,'Room 215 Kiosk','215','20efe99b31fb609c289137748d846e9b4cddb5cb80099ea3f2786aef2ea7c9f9','active',NULL,'2026-12-09 11:44:48'),(20,'Room 221 Kiosk','221','ce293fe63bc50f7adcdcd003b92b833bd2f2f895005782c69d6daac317aee3aa','active',NULL,'2026-12-09 11:44:48'),(21,'Room 222 Kiosk','222','2553c8a5e9b950d87c37c2a0e659f18029683cdd56bd66f9e4218dbd9812f501','active',NULL,'2026-12-09 11:44:48'),(22,'Room 223 Kiosk','223','9d98fde4a69370d6cb9447ad0ff916f890484aec79aef937c086212dab067c6b','active',NULL,'2026-12-09 11:44:48'),(23,'Room 224 Kiosk','224','8525a07d44e46f8c947a6a47dcc6d2483b9acfbf2903ef9e46f25583373a77c9','active',NULL,'2026-12-09 11:44:48'),(24,'Room 225 Kiosk','225','697d6fe19da1fc3b0319eacc687b166e7dcfaf52eae76823827388ddf3a0ed54','active',NULL,'2026-12-09 11:44:48'),(25,'Room 311 Kiosk','311','9e19e52e6b3bc8d2068326f50346ec2725cb02b3c8fe9f95e5575b4d2aac47ba','active',NULL,'2026-12-09 11:44:48'),(26,'Room 312 Kiosk','312','528d2afc31e7c5fbbfcbe29e3339239a4ec6ad2d4984681494f20a81cd8cda62','active',NULL,'2026-12-09 11:44:48'),(27,'Room 313 - Audio Visual Room (AVR)','313','e1869f4a752a9d9615f2ed30278e44e52fee4d92aa4cf908fe1705c20a4b4b76','active',NULL,'2026-12-09 11:44:48'),(28,'Room 314A Kiosk','314A','1616e8ef5b85608ad56abef36b7717c8573b39f27b5aa93b4077a0a5f5023f25','active',NULL,'2026-12-09 11:44:48'),(29,'Room 314B Kiosk','314B','2ee200614becdcc52e4978b2e6d46d2c36dae7a6519374fa08d5f62ed0871c07','active',NULL,'2026-12-09 11:44:48'),(30,'Room 315 - HM Lab','315','bba6159e6d6d48aa0ccb58dc30215062590a26dd724ef4c6304e90c1e33f57d6','active',NULL,'2026-12-09 11:44:48'),(31,'Room 321 Kiosk','321','0318a9583b4eae03673c84cbd701f687f4cd356e610034d07412d1299c2dd16a','active',NULL,'2026-12-09 11:44:48'),(32,'Room 322A - Computer Laboratory 1 (CL1)','322A','a47596b54872d407af467c44abddbf42f650d24d49bccf5adf94958f107d67a7','active',NULL,'2026-12-09 11:44:48'),(33,'Room 322B - Computer Laboratory 2 (CL2)','322B','4c68ff621bd7364c3e4735b8fa55a943b2be6468fadc164720175acb2b1bcbf4','active',NULL,'2026-12-09 11:44:48'),(34,'Room 323A - Computer Laboratory 3 (CL3)','323A','03402ee1bc06c0fad808aab283aa244433f6126d538960e5895dbdc0910669e0','active',NULL,'2026-12-09 11:44:48'),(35,'Room 323B - Computer Laboratory 4 (CL4)','323B','4d07155a2ae3daf5aa3f7d13ab0afe3d237589b9753a867737f49c9e718175f6','active',NULL,'2026-12-09 11:44:48'),(36,'Room 324 Kiosk','324','76afb384b323bfd9c8fe6257480f8a7f7d091c01df36ef603b013db5354a1b6b','active',NULL,'2026-12-09 11:44:48'),(37,'Room 325 Kiosk','325','825114d9daf2f730c80df4773869db475f73a08db9ee395294837933b232f456','active',NULL,'2026-12-09 11:44:48'),(38,'Room 331 Kiosk','331','7ccaf8f7da9b17073fcbdea1482bec3ffc13b4703c9f12e89838a4a074139c43','active',NULL,'2026-12-09 11:44:48'),(39,'Room 332 Kiosk','332','ca640f9f9a0bce4da9e77686285891151a34715fa7018dde49d1c24784ba2186','active',NULL,'2026-12-09 11:44:48'),(40,'Room 333A Kiosk','333A','f8dd90a07c67ab491c09d755a527f09755637dafef34bef72c446b3f81c113fc','active',NULL,'2026-12-09 11:44:48'),(41,'Room 333B Kiosk','333B','6601ebb54e4793315fe3c3eccf9a097f5f183da9b637409bd3b25777fc68e21a','active',NULL,'2026-12-09 11:44:48'),(42,'Room 334A Kiosk','334A','ed85ccf5c7f7c0c0153795b51c113860f73b4eaec2f68b4ff3c52a3b5c71b16f','active',NULL,'2026-12-09 11:44:48'),(43,'Room 334B Kiosk','334B','a590d71922a016dcedaeebf7146ba0c3229447371c5211efe6231f4a63741807','active',NULL,'2026-12-09 11:44:48'),(44,'Room 335 Kiosk','335','258873220d9b2c906fa6ce75e5d4cbed44ad3aba3bb402d2e3654c182610f1cb','active',NULL,'2026-12-09 11:44:48'),(45,'Room 341A Kiosk','341A','b202934ac9d323b3a854117842a4a845adf26b79bba29a80cb4b2d76b6ac89ca','active',NULL,'2026-12-09 11:44:48'),(46,'Room 341B Kiosk','341B','062d069de937d592b6208dfa621d24bc53f7eb5d40ac941e0c8687767d427b22','active',NULL,'2026-12-09 11:44:48'),(47,'Room 342A Kiosk','342A','6b968220d8e795956c5efb03fa29ab7dcf762c951224076f30a4c26dbfb6269c','active',NULL,'2026-12-09 11:44:48'),(48,'Room 342B Kiosk','342B','53bba44a1ff60e00df0784a9bfd32b6765c7acd93d66fb65c29076cfce412c16','active',NULL,'2026-12-09 11:44:48'),(49,'Room 343A Kiosk','343A','23429b9ad00c0d38add16fce261d985cda3b73aad08c5943aa394d8152b7e3ca','active',NULL,'2026-12-09 11:44:48'),(50,'Room 343B Kiosk','343B','88dfcc28723d5e3d334c3215b4f386cb0c52a1f81fceec4649544d50bab31bee','active',NULL,'2026-12-09 11:44:48'),(51,'Room 344 Kiosk','344','0092f067c1ddfe8f8c96eab056351a8c8b23881bb371590063aeb7f4ba5083af','active',NULL,'2026-12-09 11:44:48'),(52,'Room 345 Kiosk','345','a43cff81bf75721035ff675f504f107577b469e100c1a9cbe82e1491bfb1e916','active',NULL,'2026-12-09 11:44:48'),(53,'Room 351 Kiosk','351','670fbd18353a6d6924c9d345919b0657e5cdcdcff8b6450da39de3397da2e0b7','active',NULL,'2026-12-09 11:44:48'),(54,'Room 352 Kiosk','352','22d03c5c1d75ff69899dd9d0d152db2c9e598f88bd69abee000ceb71919a4989','active',NULL,'2026-12-09 11:44:48'),(55,'Room 353 Kiosk','353','ff4ccfb9c08ccc31a851a8fede403590c8a219dbd2995e7989d6c141f954aa14','active',NULL,'2026-12-09 11:44:48'),(56,'Room 354 Kiosk','354','9afef0a1ed462f8dbcb67da73fe27122442d91772845c1500f843cfa3be84254','active',NULL,'2026-12-09 11:44:48'),(57,'Room 355 Kiosk','355','bd142afa306e41218f4840a28fe55cb6defb5bb4293cf82a3f67022c74d2e069','active',NULL,'2026-12-09 11:44:48'),(58,'Room 356 Kiosk','356','70e38f291107f877c33230aa5f169216aba62cd588034ed4a7b4268fc685f118','active',NULL,'2026-12-09 11:44:48'),(59,'Room 357 Kiosk','357','16cb08a7adc00516408d2a99b41190f81b3c51fbb1df2c5bbf2dfd07db674a3d','active',NULL,'2026-12-09 11:44:48'),(60,'Room 358 Kiosk','358','e5f899c44e6ee05973330e3861a9c7ecba7413653d8a6483ffeeb6134a2b35e5','active',NULL,'2026-12-09 11:44:48'),(61,'Room 359 Kiosk','359','98e25f1aae454098a132080eb91b4ca851d4b65aa62cfdd7240e346ddc02e329','active',NULL,'2026-12-09 11:44:48');
/*!40000 ALTER TABLE `attendance_kiosks` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `attendance_records`
--

DROP TABLE IF EXISTS `attendance_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `attendance_records` (
  `attendance_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `session_id` bigint(20) unsigned NOT NULL,
  `student_user_id` bigint(20) unsigned NOT NULL,
  `attendance_status` enum('present','late','excused','absent') NOT NULL,
  `verification_method` enum('face','staff_verified','system') NOT NULL,
  `checked_in_at` datetime DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`attendance_id`),
  UNIQUE KEY `uq_attendance_session_student` (`session_id`,`student_user_id`),
  KEY `ix_attendance_records_status` (`attendance_status`,`session_id`),
  KEY `ix_attendance_records_student_time` (`student_user_id`,`checked_in_at`),
  CONSTRAINT `fk_attendance_records_session` FOREIGN KEY (`session_id`) REFERENCES `attendance_sessions` (`session_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_attendance_records_student` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `attendance_records`
--

LOCK TABLES `attendance_records` WRITE;
/*!40000 ALTER TABLE `attendance_records` DISABLE KEYS */;
/*!40000 ALTER TABLE `attendance_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `attendance_sessions`
--

DROP TABLE IF EXISTS `attendance_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `attendance_sessions` (
  `session_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `meeting_id` bigint(20) unsigned NOT NULL,
  `kiosk_id` bigint(20) unsigned NOT NULL,
  `session_date` date NOT NULL,
  `starts_at` datetime NOT NULL,
  `ends_at` datetime NOT NULL,
  `attendance_deadline` datetime NOT NULL,
  `grace_minutes` smallint(5) unsigned NOT NULL DEFAULT 10,
  `session_status` enum('active','paused','closed') NOT NULL DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `closed_at` datetime DEFAULT NULL,
  `absences_finalized_at` datetime DEFAULT NULL,
  PRIMARY KEY (`session_id`),
  UNIQUE KEY `uq_attendance_meeting_date` (`meeting_id`,`session_date`),
  KEY `ix_attendance_sessions_status_dates` (`session_status`,`starts_at`,`attendance_deadline`),
  KEY `ix_attendance_sessions_kiosk_date` (`kiosk_id`,`session_date`),
  CONSTRAINT `fk_attendance_sessions_kiosk` FOREIGN KEY (`kiosk_id`) REFERENCES `attendance_kiosks` (`kiosk_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_attendance_sessions_meeting` FOREIGN KEY (`meeting_id`) REFERENCES `class_meetings` (`meeting_id`) ON UPDATE CASCADE,
  CONSTRAINT `chk_attendance_session_dates` CHECK (`ends_at` > `starts_at` and `attendance_deadline` >= `starts_at`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `attendance_sessions`
--

LOCK TABLES `attendance_sessions` WRITE;
/*!40000 ALTER TABLE `attendance_sessions` DISABLE KEYS */;
/*!40000 ALTER TABLE `attendance_sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `attendance_settings`
--

DROP TABLE IF EXISTS `attendance_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `attendance_settings` (
  `setting_id` tinyint(3) unsigned NOT NULL,
  `grace_minutes` smallint(5) unsigned NOT NULL DEFAULT 10,
  `attendance_window_minutes` smallint(5) unsigned NOT NULL DEFAULT 360,
  `face_similarity_threshold` decimal(3,2) NOT NULL DEFAULT 0.50,
  `face_quality_threshold` decimal(3,2) NOT NULL DEFAULT 0.60,
  `updated_by_user_id` bigint(20) unsigned DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`setting_id`),
  KEY `fk_attendance_settings_updater` (`updated_by_user_id`),
  CONSTRAINT `fk_attendance_settings_updater` FOREIGN KEY (`updated_by_user_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `chk_attendance_settings_singleton` CHECK (`setting_id` = 1),
  CONSTRAINT `chk_attendance_grace` CHECK (`grace_minutes` <= 60),
  CONSTRAINT `chk_attendance_window` CHECK (`attendance_window_minutes` between 15 and 480),
  CONSTRAINT `chk_face_similarity_threshold` CHECK (`face_similarity_threshold` between 0.30 and 0.90),
  CONSTRAINT `chk_face_quality_threshold` CHECK (`face_quality_threshold` between 0.40 and 0.95)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `attendance_settings`
--

LOCK TABLES `attendance_settings` WRITE;
/*!40000 ALTER TABLE `attendance_settings` DISABLE KEYS */;
INSERT INTO `attendance_settings` VALUES (1,10,360,0.50,0.60,NULL,'2026-12-07 05:39:15');
/*!40000 ALTER TABLE `attendance_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bscs_course_prerequisites`
--

DROP TABLE IF EXISTS `bscs_course_prerequisites`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `bscs_course_prerequisites` (
  `course_id` int(10) unsigned NOT NULL,
  `program_id` varchar(10) NOT NULL,
  `prerequisite_course_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`course_id`,`program_id`,`prerequisite_course_id`),
  KEY `fk_bscs_prerequisite_course` (`prerequisite_course_id`),
  CONSTRAINT `fk_bscs_prerequisite_assignment` FOREIGN KEY (`course_id`, `program_id`) REFERENCES `course_programs` (`course_id`, `program_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_bscs_prerequisite_course` FOREIGN KEY (`prerequisite_course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `chk_bscs_prerequisite_no_self` CHECK (`course_id` <> `prerequisite_course_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bscs_course_prerequisites`
--

LOCK TABLES `bscs_course_prerequisites` WRITE;
/*!40000 ALTER TABLE `bscs_course_prerequisites` DISABLE KEYS */;
INSERT INTO `bscs_course_prerequisites` VALUES (22,'CS-02',12),(23,'CS-02',15),(24,'CS-02',14),(25,'CS-02',16),(26,'CS-02',17),(28,'CS-02',20),(29,'CS-02',13),(30,'CS-02',13),(30,'CS-02',23),(31,'CS-02',23),(32,'CS-02',23),(33,'CS-02',14),(34,'CS-02',16),(37,'CS-02',28),(38,'CS-02',30),(39,'CS-02',31),(39,'CS-02',32),(40,'CS-02',23),(41,'CS-02',32),(42,'CS-02',16),(43,'CS-02',37),(44,'CS-02',39),(45,'CS-02',40),(46,'CS-02',24),(47,'CS-02',23),(48,'CS-02',24),(50,'CS-02',27),(51,'CS-02',37),(52,'CS-02',43),(52,'CS-02',47),(53,'CS-02',40),(54,'CS-02',40),(56,'CS-02',32),(58,'CS-02',56),(59,'CS-02',53),(60,'CS-02',29),(60,'CS-02',31),(60,'CS-02',51),(61,'CS-02',30),(65,'CS-02',30),(66,'CS-02',62);
/*!40000 ALTER TABLE `bscs_course_prerequisites` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bsit_course_prerequisites`
--

DROP TABLE IF EXISTS `bsit_course_prerequisites`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `bsit_course_prerequisites` (
  `course_id` int(10) unsigned NOT NULL,
  `program_id` varchar(10) NOT NULL,
  `prerequisite_course_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`course_id`,`program_id`,`prerequisite_course_id`),
  KEY `fk_bsit_prerequisite_course` (`prerequisite_course_id`),
  CONSTRAINT `fk_bsit_prerequisite_assignment` FOREIGN KEY (`course_id`, `program_id`) REFERENCES `course_programs` (`course_id`, `program_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_bsit_prerequisite_course` FOREIGN KEY (`prerequisite_course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `chk_bsit_prerequisite_no_self` CHECK (`course_id` <> `prerequisite_course_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bsit_course_prerequisites`
--

LOCK TABLES `bsit_course_prerequisites` WRITE;
/*!40000 ALTER TABLE `bsit_course_prerequisites` DISABLE KEYS */;
INSERT INTO `bsit_course_prerequisites` VALUES (22,'IT-03',12),(23,'IT-03',15),(24,'IT-03',14),(25,'IT-03',16),(26,'IT-03',17),(31,'IT-03',23),(32,'IT-03',23),(34,'IT-03',16),(40,'IT-03',31),(41,'IT-03',32),(42,'IT-03',16),(48,'IT-03',41),(50,'IT-03',27),(56,'IT-03',72),(67,'IT-03',23),(68,'IT-03',31),(68,'IT-03',67),(72,'IT-03',68),(73,'IT-03',67),(75,'IT-03',13),(75,'IT-03',71),(76,'IT-03',58),(77,'IT-03',24),(78,'IT-03',56),(79,'IT-03',73),(80,'IT-03',48),(80,'IT-03',55),(80,'IT-03',56),(81,'IT-03',68),(82,'IT-03',72),(83,'IT-03',78),(84,'IT-03',80),(85,'IT-03',48),(85,'IT-03',56);
/*!40000 ALTER TABLE `bsit_course_prerequisites` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `checklist_courses`
--

DROP TABLE IF EXISTS `checklist_courses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `checklist_courses` (
  `checklist_id` int(10) unsigned NOT NULL,
  `course_id` int(10) unsigned NOT NULL,
  `year_level` tinyint(3) unsigned NOT NULL,
  `semester` tinyint(3) unsigned NOT NULL,
  `display_code` varchar(24) NOT NULL,
  `display_title` varchar(180) NOT NULL,
  `source_row` smallint(5) unsigned NOT NULL,
  `source_credits` decimal(5,2) DEFAULT NULL,
  `source_prerequisite` varchar(255) NOT NULL,
  `lecture_minutes` smallint(5) unsigned DEFAULT NULL,
  `laboratory_minutes` smallint(5) unsigned DEFAULT NULL,
  `contact_reference` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`checklist_id`,`course_id`),
  KEY `course_id` (`course_id`),
  CONSTRAINT `checklist_courses_ibfk_1` FOREIGN KEY (`checklist_id`) REFERENCES `reference_checklists` (`checklist_id`),
  CONSTRAINT `checklist_courses_ibfk_2` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `CONSTRAINT_1` CHECK (`year_level` between 1 and 4),
  CONSTRAINT `CONSTRAINT_2` CHECK (`semester` between 1 and 3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `checklist_courses`
--

LOCK TABLES `checklist_courses` WRITE;
/*!40000 ALTER TABLE `checklist_courses` DISABLE KEYS */;
INSERT INTO `checklist_courses` VALUES (1,10,1,1,'GNED 02','Ethics',23,3.00,'',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D23:E23'),(1,11,1,1,'GNED 05','Purposive Communication',24,3.00,'',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D24:E24'),(1,12,1,1,'GNED 11','KontesktwalisadongKomunikasyonsa Filipino',25,3.00,'',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D25:E25'),(1,13,1,1,'COSC 50','Discrete Structures I',26,3.00,'',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D26:E26'),(1,14,1,1,'DCIT 21','Introduction to Computing',27,3.00,'',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D27:E27'),(1,15,1,1,'DCIT 22','Computer Programming I',28,3.00,'',60,360,'BSCS-CHECKLIST.xlsx:Sheet1!D28:E28'),(1,16,1,1,'FITT 1','Movement Enhancement',29,2.00,'',120,0,'BSCS-CHECKLIST.xlsx:Sheet1!D29:E29'),(1,17,1,1,'NSTP 1','National Service Training Program 1',30,3.00,'',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D30:E30'),(1,18,1,1,'CvSU 101','Institutional Orientation (non-credit)',31,-1.00,'',60,0,'BSCS-CHECKLIST.xlsx:Sheet1!D31:E31'),(1,19,1,2,'GNED 01','Art Appreciation',38,3.00,'None',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D38:E38'),(1,20,1,2,'GNED 03','Mathematics in the Modern World',39,3.00,'None',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D39:E39'),(1,21,1,2,'GNED 06','Science, Technology and Society',40,3.00,'None',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D40:E40'),(1,22,1,2,'GNED 12','Dalumat Ng/Sa Filipino',41,3.00,'GNED 11',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D41:E41'),(1,23,1,2,'DCIT 23','Computer Programming II',42,3.00,'DCIT 22',60,120,'BSCS-CHECKLIST.xlsx:Sheet1!D42:E42'),(1,24,1,2,'ITEC 50','Web Systems and Technologies',43,3.00,'DCIT 21',120,60,'BSCS-CHECKLIST.xlsx:Sheet1!D43:E43'),(1,25,1,2,'FITT 2','Fitness Exercises',44,2.00,'FITT 1',120,0,'BSCS-CHECKLIST.xlsx:Sheet1!D44:E44'),(1,26,1,2,'NSTP 2','National Service Training Program 2',45,3.00,'NSTP 1',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D45:E45'),(1,27,2,1,'GNED 04','MgaBabasahinHinggilsaKasaysayan ng Pilipinas',53,3.00,'None',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D53:E53'),(1,28,2,1,'MATH 1','Analytic Geometry',54,3.00,'GNED 03',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D54:E54'),(1,29,2,1,'COSC 55','Discrete Structures II',55,3.00,'COSC 50',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D55:E55'),(1,30,2,1,'COSC 60','Digital Logic Design',56,3.00,'COSC 50, DCIT 23',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D56:E56'),(1,31,2,1,'DCIT 50','Object Oriented Programming',57,3.00,'DCIT 23',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D57:E57'),(1,32,2,1,'DCIT 24','Information Management',58,3.00,'DCIT 23',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D58:E58'),(1,33,2,1,'INSY 50','Fundamentals of Information Systems',59,3.00,'DCIT 21',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D59:E59'),(1,34,2,1,'FITT 3','Physical Activities towards Health and Fitness 1',60,2.00,'FITT 1',120,0,'BSCS-CHECKLIST.xlsx:Sheet1!D60:E60'),(1,35,2,2,'GNED 08','Understanding the Self',67,3.00,'None',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D67:E67'),(1,36,2,2,'GNED 14','PanitikangPanlipunan',68,3.00,'None',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D68:E68'),(1,37,2,2,'MATH 2','Calculus',69,3.00,'MATH 1',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D69:E69'),(1,38,2,2,'COSC 65','Architecture and Organization',70,3.00,'COSC 60',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D70:E70'),(1,39,2,2,'COSC 70','Software Engineering I',71,3.00,'DCIT 50, DCIT 24',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D71:E71'),(1,40,2,2,'DCIT 25','Data Structures and Algorithms',72,3.00,'DCIT 23',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D72:E72'),(1,41,2,2,'DCIT 55','Advanced Database Management System',73,3.00,'DCIT 24',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D73:E73'),(1,42,2,2,'FITT 4','Physical Activities towards Health and Fitness 2',74,2.00,'FITT 1',120,0,'BSCS-CHECKLIST.xlsx:Sheet1!D74:E74'),(1,43,3,1,'MATH 3','Linear Algebra',82,3.00,'MATH 2',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D82:E82'),(1,44,3,1,'COSC 75','Software Engineering II',83,3.00,'COSC 70',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D83:E83'),(1,45,3,1,'COSC 80','Operating Systems',84,3.00,'DCIT 25',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D84:E84'),(1,46,3,1,'COSC 85','Networks and Communication',85,3.00,'ITEC 50',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D85:E85'),(1,47,3,1,'COSC 101','CS Elective 1 (Computer Graphics and Visual Computing)',86,3.00,'DCIT 23',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D86:E86'),(1,48,3,1,'DCIT 26','Applications Dev\'t and Emerging Technologies',87,3.00,'ITEC 50',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D87:E87'),(1,49,3,1,'DCIT 65','Social and Professional Issues',88,3.00,'None',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D88:E88'),(1,50,3,2,'GNED 09','Life and Works of Rizal',95,3.00,'GNED 04',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D95:E95'),(1,51,3,2,'MATH 4','Experimental Statistics',96,3.00,'MATH 2',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D96:E96'),(1,52,3,2,'COSC 106','CS Elective 2 (Introduction to Game Development)',97,3.00,'MATH 3, COSC 101',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D97:E97'),(1,53,3,2,'COSC 90','Design and Analysis of Algorithm',98,3.00,'DCIT 25',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D98:E98'),(1,54,3,2,'COSC 95','Programming Languages',99,3.00,'DCIT 25',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D99:E99'),(1,55,3,2,'DCIT 60','Methods of Research',100,3.00,'3rd yr. Standing',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D100:E100'),(1,56,3,2,'ITEC 85','Information Assurance and Security',101,NULL,'DCIT 24',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D101:E101'),(1,57,3,3,'COSC 199','Practicum',108,3.00,'Incoming 4th yr.',NULL,NULL,'BSCS-CHECKLIST.xlsx:Sheet1!D108:E108'),(1,58,4,1,'ITEC 80','Human Computer Interaction',116,3.00,'ITEC 85',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D116:E116'),(1,59,4,1,'COSC 100','Automata Theory and Formal Languages',117,3.00,'COSC 90',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D117:E117'),(1,60,4,1,'COSC 105','Intelligent Systems',118,3.00,'MATH 4, COSC 55, DCIT 50',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D118:E118'),(1,61,4,1,'COSC 111','CS Elective 3 (Internet of Things)',119,3.00,'COSC 60',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D119:E119'),(1,62,4,1,'COSC 200A','Undergraduate Thesis I',120,3.00,'4th year Standing',60,0,'BSCS-CHECKLIST.xlsx:Sheet1!D120:E120'),(1,63,4,2,'GNED 07','The Contemporary World',127,3.00,'None',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D127:E127'),(1,64,4,2,'GNED 10','Gender and Society',128,3.00,'None',180,0,'BSCS-CHECKLIST.xlsx:Sheet1!D128:E128'),(1,65,4,2,'COSC 110','Numerical and Symbolic Computation',129,3.00,'COSC 60',120,180,'BSCS-CHECKLIST.xlsx:Sheet1!D129:E129'),(1,66,4,2,'COSC 200B','Undergraduate Thesis II',130,3.00,'COSC 200A',60,0,'BSCS-CHECKLIST.xlsx:Sheet1!D130:E130'),(2,10,1,1,'GNED 02','Ethics',21,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D21:E21'),(2,11,1,1,'GNED 05','Purposive Communication',22,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D22:E22'),(2,12,1,1,'GNED 10','Kontekstwalisadong Komunikasyon sa Filipino',23,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D23:E23'),(2,13,1,1,'COSC 50','Discrete Structure',24,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D24:E24'),(2,14,1,1,'DCIT 21','Introduction to Computing',25,3.00,'',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D25:E25'),(2,15,1,1,'DCIT 22','Computer Programming 1',26,3.00,'',60,360,'BSIT-CHECKLIST.xlsx:Sheet1!D26:E26'),(2,16,1,1,'FITT 1','Movement Enhancement',27,2.00,'',120,0,'BSIT-CHECKLIST.xlsx:Sheet1!D27:E27'),(2,17,1,1,'NSTP 1','National Service Training Program 1',28,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D28:E28'),(2,18,1,1,'CvSU 101','Institutional Orientation',29,-1.00,'',NULL,NULL,'BSIT-CHECKLIST.xlsx:Sheet1!D29:E29'),(2,19,1,2,'GNED 01','Arts Appreciation',33,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D33:E33'),(2,20,1,2,'GED 03','Mathematics in the Modern World',36,3.00,'',NULL,NULL,'BSIT-CHECKLIST.xlsx:Sheet1!D36:E36'),(2,21,1,2,'GNED 06','Science, Technology, and Society',34,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D34:E34'),(2,22,1,2,'GNED 11','Panitikang Panlipunan',35,3.00,'GNED 10',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D35:E35'),(2,23,1,2,'DCIT 23','Computer Programming 2',37,3.00,'DCIT 22',60,360,'BSIT-CHECKLIST.xlsx:Sheet1!D37:E37'),(2,24,1,2,'ITEC 50','Web System and Technologies 1 ',38,3.00,'DCIT 21*',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D38:E38'),(2,25,1,2,'FITT 2','Fitness Exercise',39,2.00,'',120,0,'BSIT-CHECKLIST.xlsx:Sheet1!D39:E39'),(2,26,1,2,'NSTP 2','National Service Training Program 2',40,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D40:E40'),(2,27,2,1,'GNED 04','Mga Babasahin Hinggilsa Kasaysayan ng Pilipinas',45,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D45:E45'),(2,31,2,1,'DCIT 50','Object Oriented Programming',50,3.00,'DCIT 23',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D50:E50'),(2,32,2,1,'DCIT 24','Information Management',49,3.00,'DCIT 23',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D49:E49'),(2,34,2,1,'FITT 3','Physical Activities towards Health and Fitness I',51,2.00,'',120,0,'BSIT-CHECKLIST.xlsx:Sheet1!D51:E51'),(2,35,2,2,'GNED 08','Understanding the Self',55,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D55:E55'),(2,40,2,2,'DCIT 25','Data Structures and Algorithms',56,3.00,'DCIT 50',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D56:E56'),(2,41,2,2,'DCIT 55','Advanced Database System',60,3.00,'DCIT 24',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D60:E60'),(2,42,2,2,'FITT 4','Physical Activities towards Health and Fitness II',62,2.00,'',120,0,'BSIT-CHECKLIST.xlsx:Sheet1!D62:E62'),(2,48,3,1,'DCIT 26','Application Development and Emerging Technologies',76,3.00,'DCIT 55',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D76:E76'),(2,49,4,1,'DCIT 65','Social and Professional Issues',93,3.00,'3rd Year Standing',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D93:E93'),(2,50,3,2,'GNED 09','Rizal: Life, Works, and Writings',81,3.00,'GNED 4',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D81:E81'),(2,55,3,1,'DCIT 60','Methods of Research',77,3.00,'3rd Year Standing',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D77:E77'),(2,56,3,1,'ITEC 85','Information Assurance and Security 1',73,3.00,'ITEC 75',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D73:E73'),(2,58,3,1,'ITEC 80','Introduction to Human Computer Interaction',72,3.00,'3rdYear Standing',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D72:E72'),(2,63,2,1,'GNED 07','The Contemporary World',46,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D46:E46'),(2,64,2,1,'GNED 12','Gender and Society',47,3.00,'',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D47:E47'),(2,67,2,1,'ITEC 55','Platform Technologies',48,3.00,'DCIT 23',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D48:E48'),(2,68,2,2,'ITEC 60','Integrated Programming and Technologies 1',57,3.00,'DCIT 50 & ITEC 55',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D57:E57'),(2,69,2,2,'ITEC 65','Open Source Technology',59,3.00,'2nd Year Standing',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D59:E59'),(2,70,2,2,'ITEC 70','Multimedia Systems',61,3.00,'2nd Year Standing',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D61:E61'),(2,71,2,3,'STAT 2','Applied Statistics',66,3.00,'2nd Year Standing',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D66:E66'),(2,72,2,3,'ITEC 75','System Integration and Architecture 1',67,3.00,'ITEC 60',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D67:E67'),(2,73,3,1,'ITEC 90','Network Fundamentals',74,3.00,'ITEC 55',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D74:E74'),(2,74,3,1,'INSY 55','System Analysis and Design',75,3.00,'3rd Year Standing',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D75:E75'),(2,75,3,2,'ITEC 95','Quantitative Methods (Modeling & Simulation)',82,3.00,'COSC 50& STAT 2',180,0,'BSIT-CHECKLIST.xlsx:Sheet1!D82:E82'),(2,76,3,2,'ITEC 101','IT ELECTIVE 1 (Human Computer Interaction 2)',83,3.00,'ITEC 80',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D83:E83'),(2,77,3,2,'ITEC 106','IT ELECTIVE 2 (Web System and Technologies 2)',84,3.00,'ITEC 50',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D84:E84'),(2,78,3,2,'ITEC 100','Information Assurance and Security 2',85,3.00,'ITEC 85',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D85:E85'),(2,79,3,2,'ITEC 105','Network Management',86,3.00,'ITEC 90',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D86:E86'),(2,80,3,2,'ITEC 200A','Capstone Project and Research 1',87,3.00,'DCIT 60, DCIT 26, ITEC 85, 70% total units taken',NULL,NULL,'BSIT-CHECKLIST.xlsx:Sheet1!D87:E87'),(2,81,4,1,'ITEC 111','IT ELECTIVE 3 (Integrated Programming and Technologies 2)',94,3.00,'ITEC 60',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D94:E94'),(2,82,4,1,'ITEC 116','IT ELECTIVE 4 (Systems Integration and Architecture 2)',95,3.00,'ITEC 75',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D95:E95'),(2,83,4,1,'ITEC 110','Systems Administration and Maintenance',96,3.00,'ITEC 100',120,180,'BSIT-CHECKLIST.xlsx:Sheet1!D96:E96'),(2,84,4,1,'ITEC 200B','Capstone Project and Research 2',97,3.00,'ITEC 200A',NULL,NULL,'BSIT-CHECKLIST.xlsx:Sheet1!D97:E97'),(2,85,4,2,'ITEC 199','Practicum (minimum 486 hours)',101,6.00,'DCIT 26, ITEC 85, 70% total units taken',NULL,NULL,'BSIT-CHECKLIST.xlsx:Sheet1!D101:E101');
/*!40000 ALTER TABLE `checklist_courses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `class_meetings`
--

DROP TABLE IF EXISTS `class_meetings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `class_meetings` (
  `meeting_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `offering_id` bigint(20) unsigned NOT NULL,
  `day_of_week` enum('monday','tuesday','wednesday','thursday','friday','saturday') NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `room` varchar(100) NOT NULL,
  `session_type` enum('lecture','laboratory') NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`meeting_id`),
  KEY `offering_id` (`offering_id`),
  KEY `room` (`room`),
  CONSTRAINT `class_meetings_ibfk_1` FOREIGN KEY (`offering_id`) REFERENCES `course_offerings` (`offering_id`),
  CONSTRAINT `class_meetings_ibfk_2` FOREIGN KEY (`room`) REFERENCES `rooms` (`room_number`) ON UPDATE CASCADE,
  CONSTRAINT `CONSTRAINT_1` CHECK (`end_time` > `start_time`),
  CONSTRAINT `CONSTRAINT_2` CHECK (`start_time` >= '07:00:00' and `end_time` <= '18:00:00')
) ENGINE=InnoDB AUTO_INCREMENT=381 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `class_meetings`
--

LOCK TABLES `class_meetings` WRITE;
/*!40000 ALTER TABLE `class_meetings` DISABLE KEYS */;
INSERT INTO `class_meetings` VALUES (11,3224,'monday','07:00:00','10:00:00','213','laboratory',0),(12,3224,'tuesday','07:00:00','10:00:00','213','laboratory',0),(13,3224,'wednesday','07:00:00','08:00:00','111','lecture',0),(14,3225,'monday','10:00:00','13:00:00','214','laboratory',0),(15,3225,'tuesday','10:00:00','13:00:00','214','laboratory',0),(16,3225,'wednesday','08:00:00','09:00:00','112','lecture',0),(17,3226,'monday','13:00:00','16:00:00','315','laboratory',0),(18,3226,'tuesday','13:00:00','16:00:00','315','laboratory',0),(19,3226,'wednesday','09:00:00','10:00:00','113','lecture',0),(20,3221,'monday','10:00:00','13:00:00','322A','laboratory',0),(21,3221,'tuesday','10:00:00','12:00:00','114','lecture',0),(22,3222,'monday','07:00:00','10:00:00','322B','laboratory',0),(23,3222,'tuesday','07:00:00','09:00:00','115','lecture',0),(24,3223,'wednesday','10:00:00','13:00:00','323A','laboratory',0),(25,3223,'monday','16:00:00','18:00:00','121','lecture',0),(26,3218,'monday','13:00:00','14:30:00','122','lecture',0),(27,3218,'tuesday','12:00:00','13:30:00','122','lecture',0),(28,3219,'monday','14:30:00','16:00:00','123','lecture',0),(29,3219,'tuesday','13:30:00','15:00:00','123','lecture',0),(30,3220,'monday','07:00:00','08:30:00','124','lecture',0),(31,3220,'tuesday','07:00:00','08:30:00','124','lecture',0),(32,3209,'monday','14:30:00','16:00:00','125','lecture',0),(33,3209,'tuesday','13:30:00','15:00:00','125','lecture',0),(34,3210,'monday','13:00:00','14:30:00','211','lecture',0),(35,3210,'tuesday','15:00:00','16:30:00','211','lecture',0),(36,3211,'monday','08:30:00','10:00:00','212','lecture',0),(37,3211,'tuesday','08:30:00','10:00:00','212','lecture',0),(38,3212,'monday','16:00:00','17:30:00','215','lecture',0),(39,3212,'tuesday','15:00:00','16:30:00','215','lecture',0),(40,3213,'tuesday','16:30:00','18:00:00','221','lecture',0),(41,3213,'wednesday','09:00:00','10:30:00','221','lecture',0),(42,3214,'monday','10:00:00','11:30:00','222','lecture',0),(43,3214,'tuesday','10:00:00','11:30:00','222','lecture',0),(44,3215,'tuesday','16:30:00','18:00:00','223','lecture',0),(45,3215,'wednesday','08:00:00','09:30:00','223','lecture',0),(46,3216,'monday','16:00:00','17:30:00','224','lecture',0),(47,3216,'wednesday','10:30:00','12:00:00','224','lecture',0),(48,3217,'monday','11:30:00','13:00:00','225','lecture',0),(49,3217,'tuesday','11:30:00','13:00:00','225','lecture',0),(50,3230,'wednesday','09:30:00','11:00:00','311','lecture',0),(51,3230,'thursday','07:00:00','08:30:00','311','lecture',0),(52,3231,'wednesday','12:00:00','13:30:00','312','lecture',0),(53,3231,'thursday','08:30:00','10:00:00','312','lecture',0),(54,3232,'tuesday','16:00:00','17:30:00','313','lecture',0),(55,3232,'wednesday','07:00:00','08:30:00','313','lecture',0),(56,3227,'wednesday','11:00:00','13:00:00','314A','lecture',0),(57,3228,'wednesday','13:30:00','15:30:00','314B','lecture',0),(58,3229,'wednesday','15:30:00','17:30:00','321','lecture',0),(59,3233,'wednesday','13:00:00','14:00:00','324','lecture',0),(60,3234,'tuesday','09:00:00','10:00:00','325','lecture',0),(61,3235,'wednesday','14:00:00','15:00:00','331','lecture',0),(82,3224,'monday','07:00:00','10:00:00','213','laboratory',0),(83,3224,'tuesday','07:00:00','10:00:00','213','laboratory',0),(84,3224,'wednesday','07:00:00','08:00:00','111','lecture',0),(85,3225,'monday','10:00:00','13:00:00','214','laboratory',0),(86,3225,'tuesday','10:00:00','13:00:00','214','laboratory',0),(87,3225,'wednesday','08:00:00','09:00:00','112','lecture',0),(88,3226,'monday','13:00:00','16:00:00','315','laboratory',0),(89,3226,'tuesday','13:00:00','16:00:00','315','laboratory',0),(90,3226,'wednesday','09:00:00','10:00:00','113','lecture',0),(91,3221,'monday','10:00:00','13:00:00','322A','laboratory',0),(92,3221,'tuesday','10:00:00','12:00:00','114','lecture',0),(93,3222,'monday','07:00:00','10:00:00','322B','laboratory',0),(94,3222,'tuesday','07:00:00','09:00:00','115','lecture',0),(95,3223,'wednesday','10:00:00','13:00:00','323A','laboratory',0),(96,3223,'monday','16:00:00','18:00:00','121','lecture',0),(97,3218,'monday','13:00:00','14:30:00','122','lecture',0),(98,3218,'tuesday','12:00:00','13:30:00','122','lecture',0),(99,3219,'monday','14:30:00','16:00:00','123','lecture',0),(100,3219,'tuesday','13:30:00','15:00:00','123','lecture',0),(101,3220,'monday','07:00:00','08:30:00','124','lecture',0),(102,3220,'tuesday','07:00:00','08:30:00','124','lecture',0),(103,3209,'monday','14:30:00','16:00:00','125','lecture',0),(104,3209,'tuesday','13:30:00','15:00:00','125','lecture',0),(105,3210,'monday','13:00:00','14:30:00','211','lecture',0),(106,3210,'tuesday','15:00:00','16:30:00','211','lecture',0),(107,3211,'monday','08:30:00','10:00:00','212','lecture',0),(108,3211,'tuesday','08:30:00','10:00:00','212','lecture',0),(109,3212,'monday','16:00:00','17:30:00','215','lecture',0),(110,3212,'tuesday','15:00:00','16:30:00','215','lecture',0),(111,3213,'tuesday','16:30:00','18:00:00','221','lecture',0),(112,3213,'wednesday','09:00:00','10:30:00','221','lecture',0),(113,3214,'monday','10:00:00','11:30:00','222','lecture',0),(114,3214,'tuesday','10:00:00','11:30:00','222','lecture',0),(115,3215,'tuesday','16:30:00','18:00:00','223','lecture',0),(116,3215,'wednesday','08:00:00','09:30:00','223','lecture',0),(117,3216,'monday','16:00:00','17:30:00','224','lecture',0),(118,3216,'wednesday','10:30:00','12:00:00','224','lecture',0),(119,3217,'monday','11:30:00','13:00:00','225','lecture',0),(120,3217,'tuesday','11:30:00','13:00:00','225','lecture',0),(121,3230,'wednesday','09:30:00','11:00:00','311','lecture',0),(122,3230,'thursday','07:00:00','08:30:00','311','lecture',0),(123,3231,'wednesday','12:00:00','13:30:00','312','lecture',0),(124,3231,'thursday','08:30:00','10:00:00','312','lecture',0),(125,3232,'tuesday','16:00:00','17:30:00','313','lecture',0),(126,3232,'wednesday','07:00:00','08:30:00','313','lecture',0),(127,3227,'wednesday','11:00:00','13:00:00','314A','lecture',0),(128,3228,'wednesday','13:30:00','15:30:00','314B','lecture',0),(129,3229,'wednesday','15:30:00','17:30:00','321','lecture',0),(130,3233,'wednesday','13:00:00','14:00:00','324','lecture',0),(131,3234,'tuesday','09:00:00','10:00:00','325','lecture',0),(132,3235,'wednesday','14:00:00','15:00:00','331','lecture',0),(134,3230,'saturday','07:00:00','10:00:00','111','lecture',0),(135,3231,'saturday','07:00:00','10:00:00','112','lecture',0),(136,3232,'saturday','07:00:00','10:00:00','113','lecture',0),(137,3224,'monday','07:00:00','10:00:00','213','laboratory',0),(138,3224,'tuesday','07:00:00','10:00:00','213','laboratory',0),(139,3224,'thursday','07:00:00','08:00:00','114','lecture',0),(140,3225,'wednesday','07:00:00','10:00:00','214','laboratory',0),(141,3225,'friday','07:00:00','10:00:00','214','laboratory',0),(142,3225,'monday','10:00:00','11:00:00','115','lecture',0),(143,3226,'thursday','08:00:00','11:00:00','315','laboratory',0),(144,3226,'tuesday','13:00:00','16:00:00','315','laboratory',0),(145,3226,'friday','10:00:00','11:00:00','121','lecture',0),(146,3221,'thursday','08:30:00','11:30:00','322A','laboratory',0),(147,3221,'monday','13:00:00','15:00:00','122','lecture',0),(148,3222,'monday','15:00:00','18:00:00','322B','laboratory',0),(149,3222,'wednesday','13:00:00','15:00:00','123','lecture',0),(150,3223,'friday','13:00:00','16:00:00','323A','laboratory',0),(151,3223,'tuesday','07:00:00','09:00:00','124','lecture',0),(152,3218,'tuesday','13:00:00','16:00:00','125','lecture',0),(153,3209,'thursday','13:00:00','16:00:00','211','lecture',0),(154,3212,'monday','15:00:00','18:00:00','212','lecture',0),(155,3219,'friday','13:00:00','16:00:00','215','lecture',0),(156,3210,'monday','07:00:00','10:00:00','221','lecture',0),(157,3213,'wednesday','15:00:00','18:00:00','222','lecture',0),(158,3216,'monday','12:00:00','15:00:00','223','lecture',0),(159,3220,'thursday','13:00:00','16:00:00','224','lecture',0),(160,3211,'friday','07:00:00','10:00:00','225','lecture',0),(161,3214,'tuesday','09:00:00','12:00:00','311','lecture',0),(162,3227,'tuesday','10:00:00','12:00:00','312','lecture',0),(163,3228,'friday','10:00:00','12:00:00','313','lecture',0),(164,3229,'thursday','16:00:00','18:00:00','314A','lecture',0),(165,3233,'thursday','16:30:00','17:30:00','314B','lecture',0),(166,3234,'wednesday','10:30:00','11:30:00','321','lecture',0),(167,3235,'friday','16:30:00','17:30:00','324','lecture',0),(168,3230,'saturday','07:00:00','10:00:00','111','lecture',0),(169,3231,'saturday','07:00:00','10:00:00','112','lecture',0),(170,3232,'saturday','07:00:00','10:00:00','113','lecture',0),(171,3224,'monday','07:00:00','10:00:00','213','laboratory',0),(172,3224,'tuesday','07:00:00','10:00:00','213','laboratory',0),(173,3224,'thursday','07:00:00','08:00:00','114','lecture',0),(174,3225,'wednesday','07:00:00','10:00:00','214','laboratory',0),(175,3225,'friday','07:00:00','10:00:00','214','laboratory',0),(176,3225,'monday','10:00:00','11:00:00','115','lecture',0),(177,3226,'thursday','08:00:00','11:00:00','315','laboratory',0),(178,3226,'tuesday','13:00:00','16:00:00','315','laboratory',0),(179,3226,'friday','10:00:00','11:00:00','121','lecture',0),(180,3221,'thursday','09:00:00','12:00:00','322A','laboratory',0),(181,3221,'monday','13:00:00','15:00:00','122','lecture',0),(182,3222,'monday','15:00:00','18:00:00','322B','laboratory',0),(183,3222,'wednesday','13:00:00','15:00:00','123','lecture',0),(184,3223,'friday','13:00:00','16:00:00','323A','laboratory',0),(185,3223,'tuesday','07:00:00','09:00:00','124','lecture',0),(186,3218,'tuesday','13:00:00','16:00:00','125','lecture',0),(187,3209,'thursday','13:00:00','16:00:00','211','lecture',0),(188,3212,'monday','15:00:00','18:00:00','212','lecture',0),(189,3219,'friday','13:00:00','16:00:00','215','lecture',0),(190,3210,'monday','07:00:00','10:00:00','221','lecture',0),(191,3213,'wednesday','15:00:00','18:00:00','222','lecture',0),(192,3216,'monday','12:00:00','15:00:00','223','lecture',0),(193,3220,'thursday','13:00:00','16:00:00','224','lecture',0),(194,3211,'friday','07:00:00','10:00:00','225','lecture',0),(195,3214,'tuesday','09:00:00','12:00:00','311','lecture',0),(196,3227,'tuesday','10:00:00','12:00:00','312','lecture',0),(197,3228,'friday','10:00:00','12:00:00','313','lecture',0),(198,3229,'thursday','16:00:00','18:00:00','314A','lecture',0),(199,3233,'thursday','17:00:00','18:00:00','314B','lecture',0),(200,3234,'wednesday','11:00:00','12:00:00','321','lecture',0),(201,3235,'friday','17:00:00','18:00:00','324','lecture',0),(202,3218,'monday','13:00:00','16:00:00','114','lecture',0),(203,3219,'wednesday','13:00:00','16:00:00','122','lecture',0),(204,3220,'thursday','07:00:00','10:00:00','125','lecture',0),(205,3233,'thursday','11:00:00','12:00:00','311','lecture',0),(206,3234,'monday','11:00:00','12:00:00','313','lecture',0),(207,3235,'friday','11:00:00','12:00:00','314B','lecture',0),(208,3221,'monday','07:00:00','10:00:00','213','laboratory',0),(209,3221,'tuesday','10:00:00','12:00:00','215','lecture',0),(210,3222,'wednesday','07:00:00','10:00:00','322A','laboratory',0),(211,3222,'friday','10:00:00','12:00:00','222','lecture',0),(212,3223,'tuesday','07:00:00','10:00:00','323B','laboratory',0),(213,3223,'thursday','10:00:00','12:00:00','224','lecture',0),(214,3224,'tuesday','07:00:00','10:00:00','214','laboratory',0),(215,3224,'thursday','07:00:00','10:00:00','315','laboratory',0),(216,3224,'monday','17:00:00','18:00:00','312','lecture',0),(217,3225,'friday','07:00:00','10:00:00','322B','laboratory',0),(218,3225,'monday','07:00:00','10:00:00','323A','laboratory',0),(219,3225,'wednesday','17:00:00','18:00:00','314A','lecture',0),(220,3226,'thursday','13:00:00','16:00:00','213','laboratory',0),(221,3226,'friday','13:00:00','16:00:00','214','laboratory',0),(222,3226,'tuesday','17:00:00','18:00:00','321','lecture',0),(223,3209,'tuesday','13:00:00','16:00:00','115','lecture',0),(224,3210,'friday','13:00:00','16:00:00','123','lecture',0),(225,3211,'friday','07:00:00','10:00:00','211','lecture',0),(226,3212,'thursday','13:00:00','16:00:00','121','lecture',0),(227,3213,'monday','13:00:00','16:00:00','124','lecture',0),(228,3214,'tuesday','13:00:00','16:00:00','212','lecture',0),(229,3230,'saturday','07:00:00','10:00:00','111','lecture',0),(230,3231,'saturday','07:00:00','10:00:00','112','lecture',0),(231,3232,'saturday','07:00:00','10:00:00','113','lecture',0),(232,3227,'monday','10:00:00','12:00:00','221','lecture',0),(233,3228,'wednesday','10:00:00','12:00:00','223','lecture',0),(234,3229,'tuesday','10:00:00','12:00:00','225','lecture',0),(235,3218,'monday','07:00:00','10:00:00','114','lecture',0),(236,3219,'wednesday','07:00:00','10:00:00','123','lecture',0),(237,3220,'thursday','14:00:00','17:00:00','212','lecture',0),(238,3233,'tuesday','13:00:00','14:00:00','314A','lecture',0),(239,3234,'friday','13:00:00','14:00:00','321','lecture',0),(240,3235,'thursday','10:00:00','11:00:00','325','lecture',0),(241,3221,'monday','14:00:00','17:00:00','213','laboratory',0),(242,3221,'thursday','10:00:00','12:00:00','223','lecture',0),(243,3222,'wednesday','14:00:00','17:00:00','322A','laboratory',0),(244,3222,'friday','10:00:00','12:00:00','225','lecture',0),(245,3223,'tuesday','14:00:00','17:00:00','323B','laboratory',0),(246,3223,'thursday','12:00:00','14:00:00','312','lecture',0),(247,3224,'tuesday','14:00:00','17:00:00','214','laboratory',0),(248,3224,'thursday','14:00:00','17:00:00','315','laboratory',0),(249,3224,'monday','17:00:00','18:00:00','314B','lecture',0),(250,3225,'friday','14:00:00','17:00:00','322B','laboratory',0),(251,3225,'monday','14:00:00','17:00:00','323A','laboratory',0),(252,3225,'wednesday','17:00:00','18:00:00','324','lecture',0),(253,3226,'thursday','07:00:00','10:00:00','213','laboratory',0),(254,3226,'friday','07:00:00','10:00:00','214','laboratory',0),(255,3226,'tuesday','17:00:00','18:00:00','331','lecture',0),(256,3209,'tuesday','07:00:00','10:00:00','115','lecture',0),(257,3210,'friday','07:00:00','10:00:00','124','lecture',0),(258,3211,'friday','14:00:00','17:00:00','215','lecture',0),(259,3212,'thursday','07:00:00','10:00:00','121','lecture',0),(260,3213,'monday','07:00:00','10:00:00','125','lecture',0),(261,3214,'tuesday','07:00:00','10:00:00','221','lecture',0),(262,3215,'monday','10:00:00','13:00:00','122','lecture',0),(263,3216,'wednesday','10:00:00','13:00:00','211','lecture',0),(264,3217,'tuesday','10:00:00','13:00:00','222','lecture',0),(265,3230,'saturday','07:00:00','10:00:00','111','lecture',0),(266,3231,'saturday','07:00:00','10:00:00','112','lecture',0),(267,3232,'saturday','07:00:00','10:00:00','113','lecture',0),(268,3227,'tuesday','10:00:00','12:00:00','224','lecture',0),(269,3228,'monday','10:00:00','12:00:00','311','lecture',0),(270,3229,'friday','10:00:00','12:00:00','313','lecture',0),(278,3218,'tuesday','13:00:00','15:00:00','125','lecture',0),(279,3219,'monday','09:00:00','11:00:00','222','lecture',0),(280,3220,'friday','09:00:00','11:00:00','312','lecture',0),(281,3233,'thursday','17:00:00','18:00:00','324','lecture',0),(282,3234,'wednesday','17:00:00','18:00:00','325','lecture',0),(283,3235,'tuesday','17:00:00','18:00:00','331','lecture',0),(284,3221,'thursday','10:00:00','12:00:00','114','lecture',0),(285,3221,'thursday','13:00:00','16:00:00','213','laboratory',0),(286,3222,'wednesday','10:00:00','12:00:00','115','lecture',0),(287,3222,'wednesday','13:00:00','16:00:00','214','laboratory',0),(288,3223,'tuesday','10:00:00','12:00:00','121','lecture',0),(289,3223,'tuesday','13:00:00','16:00:00','315','laboratory',0),(290,3224,'monday','07:00:00','08:00:00','122','lecture',0),(291,3224,'monday','09:00:00','12:00:00','322A','laboratory',0),(292,3224,'tuesday','09:00:00','12:00:00','323B','laboratory',0),(293,3225,'friday','07:00:00','08:00:00','123','lecture',0),(294,3225,'friday','09:00:00','12:00:00','322B','laboratory',0),(295,3225,'monday','13:00:00','16:00:00','213','laboratory',0),(296,3226,'thursday','07:00:00','08:00:00','124','lecture',0),(297,3226,'thursday','09:00:00','12:00:00','323A','laboratory',0),(298,3226,'friday','13:00:00','16:00:00','214','laboratory',0),(299,3209,'monday','13:00:00','15:00:00','211','lecture',0),(300,3210,'friday','13:00:00','15:00:00','223','lecture',0),(301,3211,'thursday','13:00:00','15:00:00','313','lecture',0),(302,3212,'tuesday','16:00:00','18:00:00','212','lecture',0),(303,3213,'wednesday','07:00:00','09:00:00','224','lecture',0),(304,3214,'tuesday','07:00:00','09:00:00','314A','lecture',0),(305,3215,'thursday','07:00:00','09:00:00','215','lecture',0),(306,3216,'monday','07:00:00','09:00:00','225','lecture',0),(307,3217,'friday','07:00:00','09:00:00','314B','lecture',0),(308,3230,'saturday','07:00:00','09:00:00','111','lecture',0),(309,3231,'saturday','07:00:00','09:00:00','112','lecture',0),(310,3232,'saturday','07:00:00','09:00:00','113','lecture',0),(311,3227,'monday','16:00:00','18:00:00','221','lecture',0),(312,3228,'friday','16:00:00','18:00:00','311','lecture',0),(313,3229,'thursday','16:00:00','18:00:00','321','lecture',0),(314,3218,'tuesday','13:00:00','15:00:00','125','lecture',1),(315,3219,'monday','09:00:00','11:00:00','222','lecture',1),(316,3220,'friday','09:00:00','11:00:00','312','lecture',1),(317,3233,'tuesday','15:00:00','16:00:00','324','lecture',1),(318,3234,'monday','11:00:00','12:00:00','325','lecture',1),(319,3235,'friday','11:00:00','12:00:00','331','lecture',1),(320,3221,'thursday','10:00:00','12:00:00','114','lecture',1),(321,3221,'thursday','13:00:00','16:00:00','213','laboratory',1),(322,3222,'wednesday','10:00:00','12:00:00','115','lecture',1),(323,3222,'wednesday','13:00:00','16:00:00','214','laboratory',1),(324,3223,'tuesday','10:00:00','12:00:00','121','lecture',1),(325,3223,'tuesday','13:00:00','16:00:00','315','laboratory',1),(326,3224,'monday','08:00:00','09:00:00','122','lecture',1),(327,3224,'monday','09:00:00','12:00:00','322A','laboratory',1),(328,3224,'tuesday','09:00:00','12:00:00','323B','laboratory',1),(329,3225,'friday','08:00:00','09:00:00','123','lecture',1),(330,3225,'friday','09:00:00','12:00:00','322B','laboratory',1),(331,3225,'monday','13:00:00','16:00:00','213','laboratory',1),(332,3226,'thursday','08:00:00','09:00:00','124','lecture',1),(333,3226,'thursday','09:00:00','12:00:00','323A','laboratory',1),(334,3226,'friday','13:00:00','16:00:00','214','laboratory',1),(335,3209,'monday','13:00:00','15:00:00','211','lecture',1),(336,3210,'friday','13:00:00','15:00:00','223','lecture',1),(337,3211,'thursday','13:00:00','15:00:00','313','lecture',1),(338,3212,'tuesday','16:00:00','18:00:00','212','lecture',1),(339,3213,'wednesday','16:00:00','18:00:00','224','lecture',1),(340,3214,'friday','16:00:00','18:00:00','314A','lecture',1),(341,3215,'thursday','16:00:00','18:00:00','215','lecture',1),(342,3216,'monday','16:00:00','18:00:00','225','lecture',1),(343,3217,'tuesday','16:00:00','18:00:00','314B','lecture',1),(344,3230,'saturday','07:00:00','09:00:00','111','lecture',1),(345,3231,'saturday','07:00:00','09:00:00','112','lecture',1),(346,3232,'saturday','07:00:00','09:00:00','113','lecture',1),(347,3227,'monday','16:00:00','18:00:00','221','lecture',1),(348,3228,'friday','16:00:00','18:00:00','311','lecture',1),(349,3229,'thursday','16:00:00','18:00:00','321','lecture',1);
/*!40000 ALTER TABLE `class_meetings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `compreface_student_faces`
--

DROP TABLE IF EXISTS `compreface_student_faces`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `compreface_student_faces` (
  `student_user_id` bigint(20) unsigned NOT NULL,
  `compreface_subject` varchar(100) NOT NULL,
  `template_status` enum('active','revoked') NOT NULL DEFAULT 'active',
  `consent_at` datetime NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`student_user_id`),
  UNIQUE KEY `uq_compreface_student_subject` (`compreface_subject`),
  KEY `ix_compreface_student_faces_status` (`template_status`),
  CONSTRAINT `fk_compreface_student_faces_student` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `compreface_student_faces`
--

LOCK TABLES `compreface_student_faces` WRITE;
/*!40000 ALTER TABLE `compreface_student_faces` DISABLE KEYS */;
/*!40000 ALTER TABLE `compreface_student_faces` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `course_instructors`
--

DROP TABLE IF EXISTS `course_instructors`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `course_instructors` (
  `course_id` int(10) unsigned NOT NULL,
  `instructor_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`course_id`,`instructor_id`),
  KEY `instructor_id` (`instructor_id`),
  CONSTRAINT `course_instructors_ibfk_1` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`) ON DELETE CASCADE,
  CONSTRAINT `course_instructors_ibfk_2` FOREIGN KEY (`instructor_id`) REFERENCES `instructors` (`instructor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_instructors`
--

LOCK TABLES `course_instructors` WRITE;
/*!40000 ALTER TABLE `course_instructors` DISABLE KEYS */;
INSERT INTO `course_instructors` VALUES (10,8),(10,9),(11,10),(11,11),(12,12),(12,13),(13,14),(13,15),(14,16),(14,17),(15,18),(15,19),(16,20),(16,21),(17,22),(17,23),(18,24),(18,25),(19,26),(19,27),(20,28),(20,29),(21,30),(21,31),(22,32),(22,33),(23,34),(23,35),(24,36),(24,37),(25,38),(25,39),(26,40),(26,41),(27,42),(27,43),(28,44),(28,45),(29,46),(29,47),(30,48),(30,49),(31,50),(31,51),(32,52),(32,53),(33,54),(33,55),(34,56),(34,57),(35,58),(35,59),(36,60),(36,61),(37,62),(37,63),(38,64),(38,65),(39,66),(39,67),(40,68),(40,69),(41,70),(41,71),(42,72),(42,73),(43,74),(43,75),(44,76),(44,77),(45,78),(45,79),(46,80),(46,81),(47,82),(47,83),(48,84),(48,85),(49,86),(49,87),(50,88),(50,89),(51,90),(51,91),(52,92),(52,93),(53,94),(53,95),(54,96),(54,97),(55,98),(55,99),(56,100),(56,101),(57,102),(57,103),(58,104),(58,105),(59,106),(59,107),(60,108),(60,109),(61,110),(61,111),(62,112),(62,113),(63,114),(63,115),(64,116),(64,117),(65,118),(65,119),(66,120),(66,121),(67,122),(67,123),(68,124),(68,125),(69,126),(69,127),(70,128),(70,129),(71,130),(71,131),(72,132),(72,133),(73,134),(73,135),(74,136),(74,137),(75,138),(75,139),(76,140),(76,141),(77,142),(77,143),(78,144),(78,145),(79,146),(79,147),(80,148),(80,149),(81,150),(81,151),(82,152),(82,153),(83,154),(83,155),(84,156),(84,157),(85,158),(85,159);
/*!40000 ALTER TABLE `course_instructors` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `course_offerings`
--

DROP TABLE IF EXISTS `course_offerings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `course_offerings` (
  `offering_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `course_id` int(10) unsigned NOT NULL,
  `section_id` int(10) unsigned NOT NULL,
  `term_id` bigint(20) unsigned NOT NULL,
  `max_slots` smallint(5) unsigned DEFAULT NULL,
  `offering_status` enum('open','closed') NOT NULL DEFAULT 'open',
  `instructor_id` int(10) unsigned DEFAULT NULL,
  `instructor_name` varchar(160) DEFAULT NULL,
  `schedule_published` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`offering_id`),
  UNIQUE KEY `uq_atlas_offering` (`course_id`,`section_id`,`term_id`),
  UNIQUE KEY `uq_atlas_offering_relation` (`offering_id`,`course_id`,`term_id`),
  KEY `section_id` (`section_id`),
  KEY `ix_atlas_offering_instructor_load` (`term_id`,`course_id`,`instructor_id`),
  KEY `fk_atlas_offering_instructor` (`instructor_id`),
  CONSTRAINT `course_offerings_ibfk_1` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `course_offerings_ibfk_2` FOREIGN KEY (`section_id`) REFERENCES `sections` (`section_id`),
  CONSTRAINT `course_offerings_ibfk_3` FOREIGN KEY (`term_id`) REFERENCES `academic_terms` (`term_id`),
  CONSTRAINT `fk_atlas_offering_instructor` FOREIGN KEY (`instructor_id`) REFERENCES `instructors` (`instructor_id`),
  CONSTRAINT `CONSTRAINT_1` CHECK (`max_slots` is null or `max_slots` > 0)
) ENGINE=InnoDB AUTO_INCREMENT=4480 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_offerings`
--

LOCK TABLES `course_offerings` WRITE;
/*!40000 ALTER TABLE `course_offerings` DISABLE KEYS */;
INSERT INTO `course_offerings` VALUES (175,10,16,1,NULL,'open',NULL,NULL,0),(176,11,16,1,NULL,'open',NULL,NULL,0),(177,12,16,1,NULL,'open',NULL,NULL,0),(178,13,16,1,NULL,'open',NULL,NULL,0),(179,14,16,1,NULL,'open',NULL,NULL,0),(180,15,16,1,NULL,'open',NULL,NULL,0),(181,16,16,1,NULL,'open',NULL,NULL,0),(182,17,16,1,NULL,'open',NULL,NULL,0),(183,18,16,1,NULL,'open',NULL,NULL,0),(184,27,17,1,NULL,'open',NULL,NULL,0),(185,28,17,1,NULL,'open',NULL,NULL,0),(186,29,17,1,NULL,'open',NULL,NULL,0),(187,30,17,1,NULL,'open',NULL,NULL,0),(188,31,17,1,NULL,'open',NULL,NULL,0),(189,32,17,1,NULL,'open',NULL,NULL,0),(190,33,17,1,NULL,'open',NULL,NULL,0),(191,34,17,1,NULL,'open',NULL,NULL,0),(199,48,2,1,NULL,'open',NULL,NULL,0),(200,55,2,1,NULL,'open',NULL,NULL,0),(201,56,2,1,NULL,'open',NULL,NULL,0),(202,58,2,1,NULL,'open',NULL,NULL,0),(203,73,2,1,NULL,'open',NULL,NULL,0),(204,74,2,1,NULL,'open',NULL,NULL,0),(722,19,16,13,NULL,'open',26,NULL,0),(723,20,16,13,NULL,'open',29,NULL,0),(724,21,16,13,NULL,'open',31,NULL,0),(725,22,16,13,NULL,'open',33,NULL,0),(726,23,16,13,NULL,'open',34,NULL,0),(727,24,16,13,NULL,'open',37,NULL,0),(728,25,16,13,NULL,'open',38,NULL,0),(729,26,16,13,NULL,'open',40,NULL,0),(730,35,17,13,NULL,'open',59,NULL,0),(731,36,17,13,NULL,'open',60,NULL,0),(732,37,17,13,NULL,'open',63,NULL,0),(733,38,17,13,NULL,'open',65,NULL,0),(734,39,17,13,NULL,'open',66,NULL,0),(735,40,17,13,NULL,'open',69,NULL,0),(736,41,17,13,NULL,'open',71,NULL,0),(737,42,17,13,NULL,'open',73,NULL,0),(739,50,2,13,NULL,'open',89,NULL,0),(746,75,2,13,NULL,'open',139,NULL,0),(747,76,2,13,NULL,'open',140,NULL,0),(748,77,2,13,NULL,'open',143,NULL,0),(749,78,2,13,NULL,'open',144,NULL,0),(750,79,2,13,NULL,'open',147,NULL,0),(751,80,2,13,NULL,'open',148,NULL,0),(1107,10,16,61,NULL,'open',8,NULL,0),(1108,11,16,61,NULL,'open',10,NULL,0),(1109,12,16,61,NULL,'open',12,NULL,0),(1110,13,16,61,NULL,'open',15,NULL,0),(1111,14,16,61,NULL,'open',16,NULL,0),(1112,15,16,61,NULL,'open',18,NULL,0),(1113,16,16,61,NULL,'open',20,NULL,0),(1114,17,16,61,NULL,'open',22,NULL,0),(1115,18,16,61,NULL,'open',24,NULL,0),(1117,27,17,61,NULL,'open',42,NULL,0),(1119,28,17,61,NULL,'open',45,NULL,0),(1121,29,17,61,NULL,'open',46,NULL,0),(1123,30,17,61,NULL,'open',48,NULL,0),(1125,31,17,61,NULL,'open',51,NULL,0),(1127,32,17,61,NULL,'open',53,NULL,0),(1129,33,17,61,NULL,'open',55,NULL,0),(1131,34,17,61,NULL,'open',57,NULL,0),(1138,48,2,61,NULL,'open',85,NULL,0),(1141,55,2,61,NULL,'open',98,NULL,0),(1142,56,2,61,NULL,'open',100,NULL,0),(1144,58,2,61,NULL,'open',104,NULL,0),(1149,73,2,61,NULL,'open',135,NULL,0),(1150,74,2,61,NULL,'open',137,NULL,0),(3209,10,399,189,NULL,'open',8,'Sofia Rivera',1),(3210,10,400,189,NULL,'open',8,'Sofia Rivera',1),(3211,10,398,189,NULL,'open',8,'Sofia Rivera',1),(3212,11,399,189,NULL,'open',11,'Teresa Mercado',1),(3213,11,400,189,NULL,'open',11,'Teresa Mercado',1),(3214,11,398,189,NULL,'open',11,'Teresa Mercado',1),(3215,12,399,189,NULL,'open',12,'Daniel Navarro',1),(3216,12,400,189,NULL,'open',12,'Daniel Navarro',1),(3217,12,398,189,NULL,'open',12,'Daniel Navarro',1),(3218,13,399,189,NULL,'open',15,'Lorenzo Sison',1),(3219,13,400,189,NULL,'open',15,'Lorenzo Sison',1),(3220,13,398,189,NULL,'open',15,'Lorenzo Sison',1),(3221,14,399,189,NULL,'open',17,'Mateo Tolentino',1),(3222,14,400,189,NULL,'open',17,'Mateo Tolentino',1),(3223,14,398,189,NULL,'open',17,'Mateo Tolentino',1),(3224,15,399,189,NULL,'open',19,'Lorenzo Gonzales',1),(3225,15,400,189,NULL,'open',19,'Lorenzo Gonzales',1),(3226,15,398,189,NULL,'open',19,'Lorenzo Gonzales',1),(3227,16,399,189,NULL,'open',20,'Victoria Ocampo',1),(3228,16,400,189,NULL,'open',20,'Victoria Ocampo',1),(3229,16,398,189,NULL,'open',20,'Victoria Ocampo',1),(3230,17,399,189,NULL,'open',23,'Carmela Manalo',1),(3231,17,400,189,NULL,'open',23,'Carmela Manalo',1),(3232,17,398,189,NULL,'open',23,'Carmela Manalo',1),(3233,18,399,189,NULL,'open',24,'Miguel Reyes',1),(3234,18,400,189,NULL,'open',24,'Miguel Reyes',1),(3235,18,398,189,NULL,'open',24,'Miguel Reyes',1);
/*!40000 ALTER TABLE `course_offerings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `course_prerequisites`
--

DROP TABLE IF EXISTS `course_prerequisites`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `course_prerequisites` (
  `course_id` int(10) unsigned NOT NULL,
  `prerequisite_course_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`course_id`,`prerequisite_course_id`),
  KEY `fk_course_prerequisite_required` (`prerequisite_course_id`),
  CONSTRAINT `fk_course_prerequisite_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_course_prerequisite_required` FOREIGN KEY (`prerequisite_course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `chk_no_self_prerequisite` CHECK (`course_id` <> `prerequisite_course_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_prerequisites`
--

LOCK TABLES `course_prerequisites` WRITE;
/*!40000 ALTER TABLE `course_prerequisites` DISABLE KEYS */;
/*!40000 ALTER TABLE `course_prerequisites` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `course_program_prerequisites`
--

DROP TABLE IF EXISTS `course_program_prerequisites`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `course_program_prerequisites` (
  `course_id` int(10) unsigned NOT NULL,
  `program_id` varchar(10) NOT NULL,
  `prerequisite_course_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`course_id`,`program_id`,`prerequisite_course_id`),
  KEY `fk_program_rule_prerequisite` (`prerequisite_course_id`),
  CONSTRAINT `fk_program_rule_course` FOREIGN KEY (`course_id`, `program_id`) REFERENCES `course_programs` (`course_id`, `program_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_program_rule_prerequisite` FOREIGN KEY (`prerequisite_course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `chk_program_rule_no_self` CHECK (`course_id` <> `prerequisite_course_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_program_prerequisites`
--

LOCK TABLES `course_program_prerequisites` WRITE;
/*!40000 ALTER TABLE `course_program_prerequisites` DISABLE KEYS */;
/*!40000 ALTER TABLE `course_program_prerequisites` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `course_programs`
--

DROP TABLE IF EXISTS `course_programs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `course_programs` (
  `course_id` int(10) unsigned NOT NULL,
  `program_id` varchar(10) NOT NULL,
  `minimum_year` tinyint(3) unsigned DEFAULT NULL,
  `minimum_credit_percent` tinyint(3) unsigned DEFAULT NULL,
  PRIMARY KEY (`course_id`,`program_id`),
  KEY `fk_course_program_program` (`program_id`),
  CONSTRAINT `fk_course_program_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_course_program_program` FOREIGN KEY (`program_id`) REFERENCES `programs` (`program_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_programs`
--

LOCK TABLES `course_programs` WRITE;
/*!40000 ALTER TABLE `course_programs` DISABLE KEYS */;
INSERT INTO `course_programs` VALUES (10,'CS-02',NULL,NULL),(10,'IT-03',NULL,NULL),(11,'CS-02',NULL,NULL),(11,'IT-03',NULL,NULL),(12,'CS-02',NULL,NULL),(12,'IT-03',NULL,NULL),(13,'CS-02',NULL,NULL),(13,'IT-03',NULL,NULL),(14,'CS-02',NULL,NULL),(14,'IT-03',NULL,NULL),(15,'CS-02',NULL,NULL),(15,'IT-03',NULL,NULL),(16,'CS-02',NULL,NULL),(16,'IT-03',NULL,NULL),(17,'CS-02',NULL,NULL),(17,'IT-03',NULL,NULL),(18,'CS-02',NULL,NULL),(18,'IT-03',NULL,NULL),(19,'CS-02',NULL,NULL),(19,'IT-03',NULL,NULL),(20,'CS-02',NULL,NULL),(20,'IT-03',NULL,NULL),(21,'CS-02',NULL,NULL),(21,'IT-03',NULL,NULL),(22,'CS-02',NULL,NULL),(22,'IT-03',NULL,NULL),(23,'CS-02',NULL,NULL),(23,'IT-03',NULL,NULL),(24,'CS-02',NULL,NULL),(24,'IT-03',NULL,NULL),(25,'CS-02',NULL,NULL),(25,'IT-03',NULL,NULL),(26,'CS-02',NULL,NULL),(26,'IT-03',NULL,NULL),(27,'CS-02',NULL,NULL),(27,'IT-03',NULL,NULL),(28,'CS-02',NULL,NULL),(29,'CS-02',NULL,NULL),(30,'CS-02',NULL,NULL),(31,'CS-02',NULL,NULL),(31,'IT-03',NULL,NULL),(32,'CS-02',NULL,NULL),(32,'IT-03',NULL,NULL),(33,'CS-02',NULL,NULL),(34,'CS-02',NULL,NULL),(34,'IT-03',NULL,NULL),(35,'CS-02',NULL,NULL),(35,'IT-03',NULL,NULL),(36,'CS-02',NULL,NULL),(37,'CS-02',NULL,NULL),(38,'CS-02',NULL,NULL),(39,'CS-02',NULL,NULL),(40,'CS-02',NULL,NULL),(40,'IT-03',NULL,NULL),(41,'CS-02',NULL,NULL),(41,'IT-03',NULL,NULL),(42,'CS-02',NULL,NULL),(42,'IT-03',NULL,NULL),(43,'CS-02',NULL,NULL),(44,'CS-02',NULL,NULL),(45,'CS-02',NULL,NULL),(46,'CS-02',NULL,NULL),(47,'CS-02',NULL,NULL),(48,'CS-02',NULL,NULL),(48,'IT-03',NULL,NULL),(49,'CS-02',NULL,NULL),(49,'IT-03',3,NULL),(50,'CS-02',NULL,NULL),(50,'IT-03',NULL,NULL),(51,'CS-02',NULL,NULL),(52,'CS-02',NULL,NULL),(53,'CS-02',NULL,NULL),(54,'CS-02',NULL,NULL),(55,'CS-02',3,NULL),(55,'IT-03',3,NULL),(56,'CS-02',NULL,NULL),(56,'IT-03',NULL,NULL),(57,'CS-02',3,NULL),(58,'CS-02',NULL,NULL),(58,'IT-03',3,NULL),(59,'CS-02',NULL,NULL),(60,'CS-02',NULL,NULL),(61,'CS-02',NULL,NULL),(62,'CS-02',4,NULL),(63,'CS-02',NULL,NULL),(63,'IT-03',NULL,NULL),(64,'CS-02',NULL,NULL),(64,'IT-03',NULL,NULL),(65,'CS-02',NULL,NULL),(66,'CS-02',NULL,NULL),(67,'IT-03',NULL,NULL),(68,'IT-03',NULL,NULL),(69,'IT-03',2,NULL),(70,'IT-03',2,NULL),(71,'IT-03',2,NULL),(72,'IT-03',NULL,NULL),(73,'IT-03',NULL,NULL),(74,'IT-03',3,NULL),(75,'IT-03',NULL,NULL),(76,'IT-03',NULL,NULL),(77,'IT-03',NULL,NULL),(78,'IT-03',NULL,NULL),(79,'IT-03',NULL,NULL),(80,'IT-03',NULL,70),(81,'IT-03',NULL,NULL),(82,'IT-03',NULL,NULL),(83,'IT-03',NULL,NULL),(84,'IT-03',NULL,NULL),(85,'IT-03',NULL,70);
/*!40000 ALTER TABLE `course_programs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `courses`
--

DROP TABLE IF EXISTS `courses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `courses` (
  `course_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `course_code` varchar(24) NOT NULL,
  `course_name` varchar(160) NOT NULL,
  `course_description` text NOT NULL,
  `credits` decimal(5,2) unsigned NOT NULL,
  `has_laboratory` tinyint(1) NOT NULL DEFAULT 0,
  `lecture_hours` decimal(5,2) NOT NULL DEFAULT 0.00,
  `laboratory_hours` decimal(5,2) NOT NULL DEFAULT 0.00,
  `course_type` varchar(20) GENERATED ALWAYS AS (if(`laboratory_hours` = 0,'lecture_only','lecture_lab')) STORED,
  `course_category` varchar(32) NOT NULL DEFAULT 'Major',
  `contact_hours_source` enum('unconfigured','checklist','manual') NOT NULL DEFAULT 'unconfigured',
  PRIMARY KEY (`course_id`),
  UNIQUE KEY `uq_courses_code` (`course_code`),
  CONSTRAINT `chk_courses_credits` CHECK (`credits` >= 0),
  CONSTRAINT `chk_course_contact_hours` CHECK (`lecture_hours` >= 0 and `laboratory_hours` >= 0)
) ENGINE=InnoDB AUTO_INCREMENT=200 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `courses`
--

LOCK TABLES `courses` WRITE;
/*!40000 ALTER TABLE `courses` DISABLE KEYS */;
INSERT INTO `courses` VALUES (10,'GNED 02','Ethics','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(11,'GNED 05','Purposive Communication','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(12,'GNED 11','Kontesktwalisadong Komunikasyon sa Filipino','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(13,'COSC 50','Discrete Structures I','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(14,'DCIT 21','Introduction to Computing','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(15,'DCIT 22','Computer Programming I','',3.00,1,1.00,6.00,'lecture_lab','Major','checklist'),(16,'PATHFIT 1','Movement Enhancement','',2.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(17,'NSTP 1','National Service Training Program 1','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(18,'CVSU 101','Institutional Orientation (non-credit)','',0.00,0,1.00,0.00,'lecture_only','GNED','checklist'),(19,'GNED 01','Art Appreciation','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(20,'GNED 03','Mathematics in the Modern World','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(21,'GNED 06','Science, Technology and Society','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(22,'GNED 12','Dalumat Ng/Sa Filipino','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(23,'DCIT 23','Computer Programming II','',3.00,1,1.00,6.00,'lecture_lab','Major','checklist'),(24,'ITEC 50','Web Systems and Technologies','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(25,'PATHFIT 2','Fitness Exercises','',2.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(26,'NSTP 2','National Service Training Program 2','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(27,'GNED 04','Mga Babasahin Hinggil sa Kasaysayan ng Pilipinas','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(28,'MATH 1','Analytic Geometry','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(29,'COSC 55','Discrete Structures II','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(30,'COSC 60','Digital Logic Design','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(31,'DCIT 50','Object Oriented Programming','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(32,'DCIT 24','Information Management','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(33,'INSY 50','Fundamentals of Information Systems','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(34,'PATHFIT 3','Physical Activities towards Health and Fitness 1','',2.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(35,'GNED 08','Understanding the Self','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(36,'GNED 14','PanitikangPanlipunan','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(37,'MATH 2','Calculus','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(38,'COSC 65','Architecture and Organization','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(39,'COSC 70','Software Engineering I','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(40,'DCIT 25','Data Structures and Algorithms','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(41,'DCIT 55','Advanced Database Management System','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(42,'PATHFIT 4','Physical Activities towards Health and Fitness 2','',2.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(43,'MATH 3','Linear Algebra','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(44,'COSC 75','Software Engineering II','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(45,'COSC 80','Operating Systems','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(46,'COSC 85','Networks and Communication','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(47,'COSC 101','CS Elective 1 (Computer Graphics and Visual Computing)','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(48,'DCIT 26','Applications Dev\'t and Emerging Technologies','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(49,'DCIT 65','Social and Professional Issues','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(50,'GNED 09','Life and Works of Rizal','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(51,'MATH 4','Experimental Statistics','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(52,'COSC 106','CS Elective 2 (Introduction to Game Development)','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(53,'COSC 90','Design and Analysis of Algorithm','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(54,'COSC 95','Programming Languages','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(55,'DCIT 60','Methods of Research','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(56,'ITEC 85','Information Assurance and Security','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(57,'COSC 199','Practicum','',3.00,0,0.00,0.00,'lecture_only','Major','checklist'),(58,'ITEC 80','Human Computer Interaction','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(59,'COSC 100','Automata Theory and Formal Languages','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(60,'COSC 105','Intelligent Systems','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(61,'COSC 111','CS Elective 3 (Internet of Things)','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(62,'COSC 200A','Undergraduate Thesis I','',3.00,0,1.00,0.00,'lecture_only','Major','checklist'),(63,'GNED 07','The Contemporary World','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(64,'GNED 10','Gender and Society','',3.00,0,2.00,0.00,'lecture_only','GNED','checklist'),(65,'COSC 110','Numerical and Symbolic Computation','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(66,'COSC 200B','Undergraduate Thesis II','',3.00,0,1.00,0.00,'lecture_only','Major','checklist'),(67,'ITEC 55','Platform Technologies','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(68,'ITEC 60','Integrated Programming and Technologies 1','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(69,'ITEC 65','Open Source Technology','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(70,'ITEC 70','Multimedia Systems','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(71,'STAT 2','Applied Statistics','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(72,'ITEC 75','System Integration and Architecture 1','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(73,'ITEC 90','Network Fundamentals','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(74,'INSY 55','System Analysis and Design','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(75,'ITEC 95','Quantitative Methods (Modeling & Simulation)','',3.00,0,2.00,0.00,'lecture_only','Major','checklist'),(76,'ITEC 101','IT ELECTIVE 1 (Human Computer Interaction 2)','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(77,'ITEC 106','IT ELECTIVE 2 (Web System and Technologies 2)','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(78,'ITEC 100','Information Assurance and Security 2','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(79,'ITEC 105','Network Management','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(80,'ITEC 200A','Capstone Project and Research 1','',3.00,0,0.00,0.00,'lecture_only','Major','checklist'),(81,'ITEC 111','IT ELECTIVE 3 (Integrated Programming and Technologies 2)','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(82,'ITEC 116','IT ELECTIVE 4 (Systems Integration and Architecture 2)','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(83,'ITEC 110','Systems Administration and Maintenance','',3.00,1,2.00,3.00,'lecture_lab','Major','checklist'),(84,'ITEC 200B','Capstone Project and Research 2','',3.00,0,0.00,0.00,'lecture_only','Major','checklist'),(85,'ITEC 199','Practicum (minimum 486 hours)','',6.00,0,0.00,0.00,'lecture_only','Major','checklist');
/*!40000 ALTER TABLE `courses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `email_otps`
--

DROP TABLE IF EXISTS `email_otps`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `email_otps` (
  `otp_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `purpose` enum('application_verification','password_reset') NOT NULL,
  `target_email` varchar(254) NOT NULL,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `otp_hash` varchar(255) NOT NULL,
  `attempts` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `max_attempts` tinyint(3) unsigned NOT NULL DEFAULT 3,
  `status` enum('active','verified','consumed','expired','invalidated') NOT NULL DEFAULT 'active',
  `verification_token_hash` char(64) DEFAULT NULL,
  `verification_token_expires_at` datetime DEFAULT NULL,
  `expires_at` datetime NOT NULL,
  `verified_at` datetime DEFAULT NULL,
  `consumed_at` datetime DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`otp_id`),
  UNIQUE KEY `uq_email_otps_verification_token` (`verification_token_hash`),
  KEY `ix_email_otps_purpose_email_status` (`purpose`,`target_email`,`status`,`created_at`),
  KEY `ix_email_otps_purpose_user_status` (`purpose`,`user_id`,`status`,`created_at`),
  KEY `ix_email_otps_expires` (`expires_at`),
  KEY `fk_email_otps_user` (`user_id`),
  CONSTRAINT `fk_email_otps_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=27 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `email_otps`
--

LOCK TABLES `email_otps` WRITE;
/*!40000 ALTER TABLE `email_otps` DISABLE KEYS */;
INSERT INTO `email_otps` VALUES (6,'application_verification','ralph.brandy07@gmail.com',NULL,'$2y$10$KXHEe.LKY5c/fWjUYHPdguMG8xFHPfWDU2b2MlPaI4jdK24CkRpMK',0,3,'invalidated',NULL,NULL,'2026-12-09 17:16:07',NULL,NULL,'127.0.0.1','2026-12-09 09:11:07'),(7,'application_verification','ralph.brandy07@gmail.com',NULL,'$2y$10$76TdSrnLfZj5oOobYbk2FeqC96PCpjNnnAjd1leJb7SLhrL/My7BC',0,3,'invalidated',NULL,NULL,'2026-12-09 17:16:23',NULL,NULL,'127.0.0.1','2026-12-09 09:11:23'),(8,'application_verification','ralph.brandy07@gmail.com',NULL,'$2y$10$9wWK0T7STWBS8yT/lya6XOZp/HnMW//ASmOnm8r4AabkLOs/Lxf/q',0,3,'invalidated',NULL,NULL,'2026-12-09 17:21:22',NULL,NULL,'127.0.0.1','2026-12-09 09:16:22'),(9,'application_verification','ralph.brandy07@gmail.com',NULL,'$2y$10$UJi/KeTLGLAw1QOl8BEs8ekbFcD4RhFCAqkzXhWixMY04v1kZsXwW',0,3,'invalidated',NULL,NULL,'2026-12-09 17:45:25',NULL,NULL,'127.0.0.1','2026-12-09 09:40:25'),(10,'application_verification','jeffersonmichaelriosa07@gmail.com',NULL,'$2y$10$7VVixs3An.Y.JOTlgDpReOT6DXxTQ/vGdg5QQckoaehmUsN0S80FS',1,3,'consumed','f1e373f2c20445f97eb21bab5777e3a8e05dfac17be48bae46c332aa35d6b444','2026-12-09 18:15:28','2026-12-09 17:49:50','2026-12-09 17:45:28','2026-12-09 18:02:33','127.0.0.1','2026-12-09 09:44:50');
/*!40000 ALTER TABLE `email_otps` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `enrollment_audit`
--

DROP TABLE IF EXISTS `enrollment_audit`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `enrollment_audit` (
  `audit_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `actor_user_id` bigint(20) unsigned NOT NULL,
  `student_user_id` bigint(20) unsigned DEFAULT NULL,
  `action` varchar(40) NOT NULL,
  `details_json` longtext NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`audit_id`),
  KEY `actor_user_id` (`actor_user_id`),
  KEY `student_user_id` (`student_user_id`),
  CONSTRAINT `enrollment_audit_ibfk_1` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `enrollment_audit_ibfk_2` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=871 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `enrollment_audit`
--

LOCK TABLES `enrollment_audit` WRITE;
/*!40000 ALTER TABLE `enrollment_audit` DISABLE KEYS */;
INSERT INTO `enrollment_audit` VALUES (9,2,NULL,'registrar_prepare','{\"action\":\"prepare\"}','2026-12-07 07:16:11'),(10,2,NULL,'registrar_offering','{\"action\":\"offering\",\"section_id\":\"16\",\"course_id\":\"13\",\"max_slots\":\"\",\"offering_status\":\"closed\"}','2026-12-07 07:17:04'),(11,2,NULL,'registrar_offering','{\"action\":\"offering\",\"section_id\":\"16\",\"course_id\":\"13\",\"max_slots\":\"\",\"offering_status\":\"open\"}','2026-12-07 07:17:07'),(13,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 02:21:48\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\"},\"after\":{\"academic_year_start\":2026,\"semester\":2,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\"}}','2026-12-07 07:20:10'),(17,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":2,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 07:20:10\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\"},\"after\":{\"academic_year_start\":2026,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\"}}','2026-12-07 07:27:18'),(28,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 07:27:18\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2026,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":true}}','2026-12-07 08:12:20'),(112,3,NULL,'ungraded_courses_marked_inc','{\"term_id\":1,\"count\":1}','2026-12-07 08:45:21'),(113,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 08:12:20\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":1},\"after\":{\"academic_year_start\":2026,\"semester\":2,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":true}}','2026-12-07 08:45:21'),(150,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":30,\"staffed\":0,\"pending\":[]}}','2026-12-07 09:09:39'),(160,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":2,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 08:45:21\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":1},\"after\":{\"academic_year_start\":2026,\"semester\":2,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false}}','2026-12-07 09:14:14'),(161,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":2,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 09:14:14\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2026,\"semester\":3,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false}}','2026-12-07 09:14:17'),(162,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":3,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 09:14:17\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2027,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false}}','2026-12-07 09:17:13'),(163,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2027,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 09:17:13\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2026,\"semester\":3,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false}}','2026-12-07 09:20:13'),(215,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":3,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 09:20:13\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2027,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":{\"year\":2027,\"semester\":1,\"incomplete_grades_created\":0,\"students_promoted\":1,\"sections_created\":3}}','2026-12-07 09:32:54'),(216,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":48,\"staffed\":0,\"pending\":[]}}','2026-12-07 09:34:33'),(254,3,NULL,'promoted_sections_retired','{\"outgoing_term_id\":60,\"sections\":[17,2]}','2026-12-07 09:48:34'),(262,3,NULL,'promoted_sections_retired','{\"outgoing_term_id\":60,\"sections\":[16]}','2026-12-07 09:49:15'),(286,3,NULL,'section_deleted','{\"section_id\":95,\"program_id\":\"CS-02\",\"year_level\":4,\"section_letter\":\"D\",\"removed_offerings\":5}','2026-12-07 09:55:57'),(287,3,NULL,'section_deleted','{\"section_id\":96,\"program_id\":\"IT-03\",\"year_level\":4,\"section_letter\":\"B\",\"removed_offerings\":5}','2026-12-07 09:56:08'),(288,3,NULL,'section_deleted','{\"section_id\":1,\"program_id\":\"CS-02\",\"year_level\":3,\"section_letter\":\"D\",\"removed_offerings\":21}','2026-12-07 09:56:15'),(382,3,NULL,'ungraded_courses_marked_inc','{\"term_id\":61,\"count\":9}','2026-12-07 10:11:11'),(383,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2027,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 09:32:54\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2027,\"semester\":2,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":{\"year\":2027,\"semester\":2,\"incomplete_grades_created\":9,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false}}','2026-12-07 10:11:11'),(445,3,NULL,'section_deleted','{\"section_id\":94,\"program_id\":\"CS-02\",\"year_level\":2,\"section_letter\":\"A\",\"removed_offerings\":8,\"removed_enrollments\":9,\"removed_submissions\":1,\"removed_assignments\":0,\"invalidated_previews\":2,\"updated_other_submissions\":0}','2026-12-07 10:19:50'),(446,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2027,\"semester\":2,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 10:11:11\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2026,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":null}','2026-12-07 11:14:09'),(447,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 11:14:09\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2026,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":null}','2026-12-07 11:14:10'),(448,2,NULL,'section_deleted','{\"section_id\":224,\"program_id\":\"CS-02\",\"year_level\":1,\"section_letter\":\"B\",\"removed_offerings\":0,\"removed_enrollments\":0,\"removed_submissions\":0,\"removed_assignments\":0,\"invalidated_previews\":0,\"updated_other_submissions\":0}','2026-12-07 13:16:45'),(449,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 11:14:10\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2026,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"closed\",\"grade_submission_open\":false},\"advance\":null}','2026-12-07 13:20:14'),(450,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 13:20:14\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"closed\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2026,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"closed\",\"grade_submission_open\":true},\"advance\":null}','2026-12-07 13:25:35'),(459,3,NULL,'ungraded_courses_marked_inc','{\"term_id\":1,\"count\":1}','2026-12-07 13:32:07'),(460,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 13:25:35\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"closed\",\"grade_submission_open\":1},\"after\":{\"academic_year_start\":2026,\"semester\":2,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":{\"year\":2026,\"semester\":2,\"incomplete_grades_created\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false}}','2026-12-07 13:32:07'),(470,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":2,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-07 13:32:07\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2026,\"semester\":2,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":true},\"advance\":null}','2026-12-08 02:08:36'),(478,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":2,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-08 02:08:36\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":1},\"after\":{\"academic_year_start\":2026,\"semester\":3,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":{\"year\":2026,\"semester\":3,\"incomplete_grades_created\":0,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false}}','2026-12-08 02:09:12'),(479,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":3,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-08 02:09:12\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2025,\"semester\":3,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":null}','2026-12-08 02:11:07'),(480,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2025,\"semester\":3,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-08 02:11:07\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2026,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":{\"year\":2026,\"semester\":1,\"incomplete_grades_created\":0,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false,\"students_promoted\":1,\"sections_created\":4}}','2026-12-08 02:11:39'),(481,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-08 02:11:39\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2026,\"semester\":3,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":null}','2026-12-08 02:12:34'),(702,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]}}','2026-12-08 05:40:23'),(703,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]}}','2026-12-08 05:40:51'),(704,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]}}','2026-12-08 05:40:52'),(705,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]}}','2026-12-08 05:40:52'),(706,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]}}','2026-12-08 05:40:52'),(707,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]}}','2026-12-08 05:40:53'),(708,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]}}','2026-12-08 05:40:53'),(709,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]}}','2026-12-08 05:40:53'),(710,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2026,\"semester\":3,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-08 02:12:34\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2027,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":{\"year\":2027,\"semester\":1,\"incomplete_grades_created\":0,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false,\"students_promoted\":0,\"sections_created\":0}}','2026-12-08 05:41:22'),(711,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":32,\"staffed\":0,\"pending\":[]}}','2026-12-08 05:41:51'),(712,3,NULL,'section_deleted','{\"section_id\":228,\"program_id\":\"CS-02\",\"year_level\":2,\"section_letter\":\"A\",\"removed_offerings\":8,\"removed_enrollments\":0,\"removed_submissions\":0,\"removed_assignments\":0,\"invalidated_previews\":0,\"updated_other_submissions\":0}','2026-12-08 05:45:12'),(713,3,NULL,'section_deleted','{\"section_id\":229,\"program_id\":\"CS-02\",\"year_level\":2,\"section_letter\":\"B\",\"removed_offerings\":8,\"removed_enrollments\":0,\"removed_submissions\":0,\"removed_assignments\":0,\"invalidated_previews\":0,\"updated_other_submissions\":0}','2026-12-08 05:45:14'),(714,3,NULL,'section_deleted','{\"section_id\":230,\"program_id\":\"CS-02\",\"year_level\":2,\"section_letter\":\"C\",\"removed_offerings\":8,\"removed_enrollments\":0,\"removed_submissions\":0,\"removed_assignments\":0,\"invalidated_previews\":0,\"updated_other_submissions\":0}','2026-12-08 05:45:16'),(715,3,NULL,'section_deleted','{\"section_id\":231,\"program_id\":\"CS-02\",\"year_level\":2,\"section_letter\":\"D\",\"removed_offerings\":8,\"removed_enrollments\":0,\"removed_submissions\":0,\"removed_assignments\":0,\"invalidated_previews\":2,\"updated_other_submissions\":0}','2026-12-08 05:45:18'),(716,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2027,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-08 05:41:22\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2024,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":null}','2026-12-08 05:45:48'),(724,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":27,\"staffed\":0,\"pending\":[]}}','2026-12-08 05:49:02'),(725,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2024,\"semester\":1,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-08 05:45:48\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2024,\"semester\":3,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":null}','2026-12-08 05:49:59'),(726,3,NULL,'academic_settings_changed','{\"before\":{\"settings_id\":1,\"academic_year_start\":2024,\"semester\":3,\"updated_by_user_id\":3,\"updated_at\":\"2026-12-08 05:49:59\",\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":0},\"after\":{\"academic_year_start\":2024,\"semester\":1,\"course_enrollment_status\":\"ongoing\",\"admission_status\":\"ongoing\",\"grade_submission_open\":false},\"advance\":null}','2026-12-08 05:50:08'),(751,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]},\"scheduling_summary\":{\"scheduled_count\":27,\"unscheduled_count\":0,\"skipped_count\":0}}','2026-12-08 12:21:28'),(752,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]},\"scheduling_summary\":{\"scheduled_count\":0,\"unscheduled_count\":0,\"skipped_count\":0}}','2026-12-08 12:21:32'),(753,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]},\"scheduling_summary\":{\"scheduled_count\":0,\"unscheduled_count\":0,\"skipped_count\":0}}','2026-12-08 12:21:33'),(754,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]},\"scheduling_summary\":{\"scheduled_count\":0,\"unscheduled_count\":0,\"skipped_count\":0}}','2026-12-08 12:21:34'),(755,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]},\"scheduling_summary\":{\"scheduled_count\":0,\"unscheduled_count\":0,\"skipped_count\":0}}','2026-12-08 12:21:36'),(792,2,NULL,'registrar_prepare','{\"action\":\"prepare\",\"assignments\":{\"prepared\":0,\"staffed\":0,\"pending\":[]},\"scheduling_summary\":{\"scheduled_count\":0,\"unscheduled_count\":0,\"skipped_count\":0}}','2026-12-08 17:18:47');
/*!40000 ALTER TABLE `enrollment_audit` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `enrollment_dropped_courses`
--

DROP TABLE IF EXISTS `enrollment_dropped_courses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `enrollment_dropped_courses` (
  `submission_id` bigint(20) unsigned NOT NULL,
  `student_user_id` bigint(20) unsigned NOT NULL,
  `course_id` int(10) unsigned NOT NULL,
  `term_id` bigint(20) unsigned NOT NULL,
  `dropped_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`submission_id`,`course_id`),
  UNIQUE KEY `uq_atlas_dropped_course` (`student_user_id`,`term_id`,`course_id`),
  KEY `ix_dropped_student_course` (`student_user_id`,`course_id`),
  KEY `course_id` (`course_id`),
  KEY `term_id` (`term_id`),
  CONSTRAINT `enrollment_dropped_courses_ibfk_1` FOREIGN KEY (`submission_id`) REFERENCES `enrollment_submissions` (`submission_id`) ON DELETE CASCADE,
  CONSTRAINT `enrollment_dropped_courses_ibfk_2` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `enrollment_dropped_courses_ibfk_3` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `enrollment_dropped_courses_ibfk_4` FOREIGN KEY (`term_id`) REFERENCES `academic_terms` (`term_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `enrollment_dropped_courses`
--

LOCK TABLES `enrollment_dropped_courses` WRITE;
/*!40000 ALTER TABLE `enrollment_dropped_courses` DISABLE KEYS */;
/*!40000 ALTER TABLE `enrollment_dropped_courses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `enrollment_previews`
--

DROP TABLE IF EXISTS `enrollment_previews`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `enrollment_previews` (
  `preview_id` char(32) NOT NULL,
  `student_user_id` bigint(20) unsigned NOT NULL,
  `term_id` bigint(20) unsigned NOT NULL,
  `plan_hash` char(64) NOT NULL,
  `plan_json` longtext NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `expires_at` datetime NOT NULL,
  PRIMARY KEY (`preview_id`),
  KEY `term_id` (`term_id`),
  KEY `ix_preview_student` (`student_user_id`,`created_at`),
  CONSTRAINT `enrollment_previews_ibfk_1` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `enrollment_previews_ibfk_2` FOREIGN KEY (`term_id`) REFERENCES `academic_terms` (`term_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `enrollment_previews`
--

LOCK TABLES `enrollment_previews` WRITE;
/*!40000 ALTER TABLE `enrollment_previews` DISABLE KEYS */;
INSERT INTO `enrollment_previews` VALUES ('4cb7c4390c411caeb682d20fb28d5ff5',379,189,'c1f855a347ff163cdd8c43d27e893b0619ede46642751f2abc63be60d58f0c6e','{\"term_id\":189,\"academic_year\":\"2024\\u20132025\",\"semester\":1,\"section_id\":399,\"section\":\"BSCS-1A\",\"approved\":[{\"course_id\":10,\"course_code\":\"GNED 02\",\"course_title\":\"Ethics\",\"credits\":3,\"is_retake\":false,\"offering_id\":3209,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Sofia Rivera\",\"reasons\":[]},{\"course_id\":11,\"course_code\":\"GNED 05\",\"course_title\":\"Purposive Communication\",\"credits\":3,\"is_retake\":false,\"offering_id\":3212,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Teresa Mercado\",\"reasons\":[]},{\"course_id\":12,\"course_code\":\"GNED 11\",\"course_title\":\"KontesktwalisadongKomunikasyonsa Filipino\",\"credits\":3,\"is_retake\":false,\"offering_id\":3215,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Daniel Navarro\",\"reasons\":[]},{\"course_id\":13,\"course_code\":\"COSC 50\",\"course_title\":\"Discrete Structures I\",\"credits\":3,\"is_retake\":false,\"offering_id\":3218,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Lorenzo Sison\",\"reasons\":[]},{\"course_id\":14,\"course_code\":\"DCIT 21\",\"course_title\":\"Introduction to Computing\",\"credits\":3,\"is_retake\":false,\"offering_id\":3221,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Mateo Tolentino\",\"reasons\":[]},{\"course_id\":15,\"course_code\":\"DCIT 22\",\"course_title\":\"Computer Programming I\",\"credits\":3,\"is_retake\":false,\"offering_id\":3224,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Lorenzo Gonzales\",\"reasons\":[]},{\"course_id\":16,\"course_code\":\"FITT 1\",\"course_title\":\"Movement Enhancement\",\"credits\":2,\"is_retake\":false,\"offering_id\":3227,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Victoria Ocampo\",\"reasons\":[]},{\"course_id\":17,\"course_code\":\"NSTP 1\",\"course_title\":\"National Service Training Program 1\",\"credits\":3,\"is_retake\":false,\"offering_id\":3230,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Carmela Manalo\",\"reasons\":[]},{\"course_id\":18,\"course_code\":\"CvSU 101\",\"course_title\":\"Institutional Orientation (non-credit)\",\"credits\":0,\"is_retake\":false,\"offering_id\":3233,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Miguel Reyes\",\"reasons\":[]}],\"retakes\":[],\"dropped\":[],\"blocked\":[],\"completed\":[],\"advance_options\":[],\"advance_course\":null,\"total_credits\":23,\"evidence_hash\":\"c26022677094a52ed00a86e5af65dfbf8815131dea810b9a6bcda4d7aec6c0f6\",\"plan_hash\":\"c1f855a347ff163cdd8c43d27e893b0619ede46642751f2abc63be60d58f0c6e\"}','2026-12-09 20:53:12','2026-12-09 21:08:12'),('4f0383a777d8b292de494a0bf1068d9f',379,189,'c1f855a347ff163cdd8c43d27e893b0619ede46642751f2abc63be60d58f0c6e','{\"term_id\":189,\"academic_year\":\"2024\\u20132025\",\"semester\":1,\"section_id\":399,\"section\":\"BSCS-1A\",\"approved\":[{\"course_id\":10,\"course_code\":\"GNED 02\",\"course_title\":\"Ethics\",\"credits\":3,\"is_retake\":false,\"offering_id\":3209,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Sofia Rivera\",\"reasons\":[]},{\"course_id\":11,\"course_code\":\"GNED 05\",\"course_title\":\"Purposive Communication\",\"credits\":3,\"is_retake\":false,\"offering_id\":3212,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Teresa Mercado\",\"reasons\":[]},{\"course_id\":12,\"course_code\":\"GNED 11\",\"course_title\":\"KontesktwalisadongKomunikasyonsa Filipino\",\"credits\":3,\"is_retake\":false,\"offering_id\":3215,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Daniel Navarro\",\"reasons\":[]},{\"course_id\":13,\"course_code\":\"COSC 50\",\"course_title\":\"Discrete Structures I\",\"credits\":3,\"is_retake\":false,\"offering_id\":3218,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Lorenzo Sison\",\"reasons\":[]},{\"course_id\":14,\"course_code\":\"DCIT 21\",\"course_title\":\"Introduction to Computing\",\"credits\":3,\"is_retake\":false,\"offering_id\":3221,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Mateo Tolentino\",\"reasons\":[]},{\"course_id\":15,\"course_code\":\"DCIT 22\",\"course_title\":\"Computer Programming I\",\"credits\":3,\"is_retake\":false,\"offering_id\":3224,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Lorenzo Gonzales\",\"reasons\":[]},{\"course_id\":16,\"course_code\":\"FITT 1\",\"course_title\":\"Movement Enhancement\",\"credits\":2,\"is_retake\":false,\"offering_id\":3227,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Victoria Ocampo\",\"reasons\":[]},{\"course_id\":17,\"course_code\":\"NSTP 1\",\"course_title\":\"National Service Training Program 1\",\"credits\":3,\"is_retake\":false,\"offering_id\":3230,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Carmela Manalo\",\"reasons\":[]},{\"course_id\":18,\"course_code\":\"CvSU 101\",\"course_title\":\"Institutional Orientation (non-credit)\",\"credits\":0,\"is_retake\":false,\"offering_id\":3233,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Miguel Reyes\",\"reasons\":[]}],\"retakes\":[],\"dropped\":[],\"blocked\":[],\"completed\":[],\"advance_options\":[],\"advance_course\":null,\"total_credits\":23,\"evidence_hash\":\"c26022677094a52ed00a86e5af65dfbf8815131dea810b9a6bcda4d7aec6c0f6\",\"plan_hash\":\"c1f855a347ff163cdd8c43d27e893b0619ede46642751f2abc63be60d58f0c6e\"}','2026-12-09 20:50:57','2026-12-09 21:05:57'),('66038a7985be837d5324272e511090d8',379,189,'c1f855a347ff163cdd8c43d27e893b0619ede46642751f2abc63be60d58f0c6e','{\"term_id\":189,\"academic_year\":\"2024\\u20132025\",\"semester\":1,\"section_id\":399,\"section\":\"BSCS-1A\",\"approved\":[{\"course_id\":10,\"course_code\":\"GNED 02\",\"course_title\":\"Ethics\",\"credits\":3,\"is_retake\":false,\"offering_id\":3209,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Sofia Rivera\",\"reasons\":[]},{\"course_id\":11,\"course_code\":\"GNED 05\",\"course_title\":\"Purposive Communication\",\"credits\":3,\"is_retake\":false,\"offering_id\":3212,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Teresa Mercado\",\"reasons\":[]},{\"course_id\":12,\"course_code\":\"GNED 11\",\"course_title\":\"KontesktwalisadongKomunikasyonsa Filipino\",\"credits\":3,\"is_retake\":false,\"offering_id\":3215,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Daniel Navarro\",\"reasons\":[]},{\"course_id\":13,\"course_code\":\"COSC 50\",\"course_title\":\"Discrete Structures I\",\"credits\":3,\"is_retake\":false,\"offering_id\":3218,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Lorenzo Sison\",\"reasons\":[]},{\"course_id\":14,\"course_code\":\"DCIT 21\",\"course_title\":\"Introduction to Computing\",\"credits\":3,\"is_retake\":false,\"offering_id\":3221,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Mateo Tolentino\",\"reasons\":[]},{\"course_id\":15,\"course_code\":\"DCIT 22\",\"course_title\":\"Computer Programming I\",\"credits\":3,\"is_retake\":false,\"offering_id\":3224,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Lorenzo Gonzales\",\"reasons\":[]},{\"course_id\":16,\"course_code\":\"FITT 1\",\"course_title\":\"Movement Enhancement\",\"credits\":2,\"is_retake\":false,\"offering_id\":3227,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Victoria Ocampo\",\"reasons\":[]},{\"course_id\":17,\"course_code\":\"NSTP 1\",\"course_title\":\"National Service Training Program 1\",\"credits\":3,\"is_retake\":false,\"offering_id\":3230,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Carmela Manalo\",\"reasons\":[]},{\"course_id\":18,\"course_code\":\"CvSU 101\",\"course_title\":\"Institutional Orientation (non-credit)\",\"credits\":0,\"is_retake\":false,\"offering_id\":3233,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Miguel Reyes\",\"reasons\":[]}],\"retakes\":[],\"dropped\":[],\"blocked\":[],\"completed\":[],\"advance_options\":[],\"advance_course\":null,\"total_credits\":23,\"evidence_hash\":\"c26022677094a52ed00a86e5af65dfbf8815131dea810b9a6bcda4d7aec6c0f6\",\"plan_hash\":\"c1f855a347ff163cdd8c43d27e893b0619ede46642751f2abc63be60d58f0c6e\"}','2026-12-10 00:55:48','2026-12-10 01:10:48'),('cc67de82f9903ef4529bb53faac4727f',379,189,'c1f855a347ff163cdd8c43d27e893b0619ede46642751f2abc63be60d58f0c6e','{\"term_id\":189,\"academic_year\":\"2024\\u20132025\",\"semester\":1,\"section_id\":399,\"section\":\"BSCS-1A\",\"approved\":[{\"course_id\":10,\"course_code\":\"GNED 02\",\"course_title\":\"Ethics\",\"credits\":3,\"is_retake\":false,\"offering_id\":3209,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Sofia Rivera\",\"reasons\":[]},{\"course_id\":11,\"course_code\":\"GNED 05\",\"course_title\":\"Purposive Communication\",\"credits\":3,\"is_retake\":false,\"offering_id\":3212,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Teresa Mercado\",\"reasons\":[]},{\"course_id\":12,\"course_code\":\"GNED 11\",\"course_title\":\"KontesktwalisadongKomunikasyonsa Filipino\",\"credits\":3,\"is_retake\":false,\"offering_id\":3215,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Daniel Navarro\",\"reasons\":[]},{\"course_id\":13,\"course_code\":\"COSC 50\",\"course_title\":\"Discrete Structures I\",\"credits\":3,\"is_retake\":false,\"offering_id\":3218,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Lorenzo Sison\",\"reasons\":[]},{\"course_id\":14,\"course_code\":\"DCIT 21\",\"course_title\":\"Introduction to Computing\",\"credits\":3,\"is_retake\":false,\"offering_id\":3221,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Mateo Tolentino\",\"reasons\":[]},{\"course_id\":15,\"course_code\":\"DCIT 22\",\"course_title\":\"Computer Programming I\",\"credits\":3,\"is_retake\":false,\"offering_id\":3224,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Lorenzo Gonzales\",\"reasons\":[]},{\"course_id\":16,\"course_code\":\"FITT 1\",\"course_title\":\"Movement Enhancement\",\"credits\":2,\"is_retake\":false,\"offering_id\":3227,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Victoria Ocampo\",\"reasons\":[]},{\"course_id\":17,\"course_code\":\"NSTP 1\",\"course_title\":\"National Service Training Program 1\",\"credits\":3,\"is_retake\":false,\"offering_id\":3230,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Carmela Manalo\",\"reasons\":[]},{\"course_id\":18,\"course_code\":\"CvSU 101\",\"course_title\":\"Institutional Orientation (non-credit)\",\"credits\":0,\"is_retake\":false,\"offering_id\":3233,\"teaching_section\":\"BSCS-1A\",\"instructor_name\":\"Miguel Reyes\",\"reasons\":[]}],\"retakes\":[],\"dropped\":[],\"blocked\":[],\"completed\":[],\"advance_options\":[],\"advance_course\":null,\"total_credits\":23,\"evidence_hash\":\"c26022677094a52ed00a86e5af65dfbf8815131dea810b9a6bcda4d7aec6c0f6\",\"plan_hash\":\"c1f855a347ff163cdd8c43d27e893b0619ede46642751f2abc63be60d58f0c6e\"}','2026-12-10 00:54:41','2026-12-10 01:09:41');
/*!40000 ALTER TABLE `enrollment_previews` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `enrollment_submissions`
--

DROP TABLE IF EXISTS `enrollment_submissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `enrollment_submissions` (
  `submission_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `student_user_id` bigint(20) unsigned NOT NULL,
  `term_id` bigint(20) unsigned NOT NULL,
  `section_id` int(10) unsigned NOT NULL,
  `preview_id` char(32) NOT NULL,
  `idempotency_key` char(36) NOT NULL,
  `plan_hash` char(64) NOT NULL,
  `total_credits` decimal(7,2) unsigned NOT NULL,
  `plan_json` longtext NOT NULL,
  `confirmed_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`submission_id`),
  UNIQUE KEY `uq_atlas_student_term` (`student_user_id`,`term_id`),
  UNIQUE KEY `uq_atlas_idempotency` (`student_user_id`,`idempotency_key`),
  KEY `term_id` (`term_id`),
  KEY `section_id` (`section_id`),
  KEY `preview_id` (`preview_id`),
  CONSTRAINT `enrollment_submissions_ibfk_1` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `enrollment_submissions_ibfk_2` FOREIGN KEY (`term_id`) REFERENCES `academic_terms` (`term_id`),
  CONSTRAINT `enrollment_submissions_ibfk_3` FOREIGN KEY (`section_id`) REFERENCES `sections` (`section_id`),
  CONSTRAINT `enrollment_submissions_ibfk_4` FOREIGN KEY (`preview_id`) REFERENCES `enrollment_previews` (`preview_id`)
) ENGINE=InnoDB AUTO_INCREMENT=165 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `enrollment_submissions`
--

LOCK TABLES `enrollment_submissions` WRITE;
/*!40000 ALTER TABLE `enrollment_submissions` DISABLE KEYS */;
/*!40000 ALTER TABLE `enrollment_submissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `enrollments`
--

DROP TABLE IF EXISTS `enrollments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `enrollments` (
  `enrollment_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `submission_id` bigint(20) unsigned NOT NULL,
  `student_user_id` bigint(20) unsigned NOT NULL,
  `offering_id` bigint(20) unsigned NOT NULL,
  `course_id` int(10) unsigned NOT NULL,
  `term_id` bigint(20) unsigned NOT NULL,
  `status` enum('approved','cancelled','graded') NOT NULL DEFAULT 'approved',
  `is_retake` tinyint(1) NOT NULL,
  `credits` decimal(5,2) unsigned NOT NULL,
  `enrolled_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`enrollment_id`),
  UNIQUE KEY `uq_atlas_enrollment_course` (`student_user_id`,`term_id`,`course_id`),
  KEY `submission_id` (`submission_id`),
  KEY `offering_id` (`offering_id`,`course_id`,`term_id`),
  CONSTRAINT `enrollments_ibfk_1` FOREIGN KEY (`submission_id`) REFERENCES `enrollment_submissions` (`submission_id`),
  CONSTRAINT `enrollments_ibfk_2` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `enrollments_ibfk_3` FOREIGN KEY (`offering_id`, `course_id`, `term_id`) REFERENCES `course_offerings` (`offering_id`, `course_id`, `term_id`)
) ENGINE=InnoDB AUTO_INCREMENT=948 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `enrollments`
--

LOCK TABLES `enrollments` WRITE;
/*!40000 ALTER TABLE `enrollments` DISABLE KEYS */;
/*!40000 ALTER TABLE `enrollments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `instructors`
--

DROP TABLE IF EXISTS `instructors`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `instructors` (
  `instructor_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `full_name` varchar(160) NOT NULL,
  PRIMARY KEY (`instructor_id`),
  UNIQUE KEY `uq_atlas_instructor_name` (`full_name`)
) ENGINE=InnoDB AUTO_INCREMENT=364 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `instructors`
--

LOCK TABLES `instructors` WRITE;
/*!40000 ALTER TABLE `instructors` DISABLE KEYS */;
INSERT INTO `instructors` VALUES (40,'Abigail Agbayani'),(112,'Abigail Flores'),(117,'Abigail Gonzales'),(115,'Abigail Manalo'),(85,'Abigail Rivera'),(42,'Abigail Sison'),(9,'Adrian Agbayani'),(111,'Adrian Del Rosario'),(135,'Adrian Dela Cruz'),(88,'Adrian Gonzales'),(31,'Adrian Magbanua'),(54,'Adrian Soriano'),(47,'Althea Abad'),(131,'Althea Pascual'),(62,'Amihan Agbayani'),(130,'Amihan Bautista'),(16,'Amihan Flores'),(134,'Amihan Mendoza'),(125,'Andres Abad'),(146,'Andres Alcantara'),(56,'Andres Cruz'),(87,'Andres Garcia'),(137,'Andres Mendoza'),(70,'Andres Soriano'),(148,'Angela Cruz'),(110,'Antonio Abad'),(27,'Antonio Gonzales'),(29,'Antonio Lim'),(104,'Antonio Ramos'),(46,'Antonio Tolentino'),(10,'Beatriz Bautista'),(43,'Beatriz Domingo'),(98,'Beatriz Flores'),(142,'Beatriz Gonzales'),(132,'Beatriz Manalo'),(140,'Carlo Alcantara'),(83,'Carlo Aquino'),(69,'Carlo Castillo'),(123,'Carlo Pascual'),(119,'Carlo Sison'),(74,'Carlo Villanueva'),(95,'Carmela Agbayani'),(23,'Carmela Manalo'),(73,'Carmela Salazar'),(61,'Carmela Soriano'),(108,'Cecilia Agbayani'),(30,'Cecilia Alcantara'),(90,'Cecilia Bautista'),(129,'Cecilia Mercado'),(78,'Cecilia Tolentino'),(116,'Daniel Garcia'),(97,'Daniel Lazaro'),(12,'Daniel Navarro'),(99,'Daniel Tolentino'),(94,'Diana Lazaro'),(59,'Diana Manalo'),(71,'Diana Reyes'),(84,'Elena Agbayani'),(158,'Elena Del Rosario'),(35,'Elena Gonzales'),(51,'Elena Salazar'),(126,'Emilio Garcia'),(49,'Emilio Rivera'),(159,'Gabriel Alcantara'),(103,'Gabriel Aquino'),(133,'Gabriel Cruz'),(114,'Gabriel Isidro'),(124,'Gabriel Lazaro'),(150,'Isabel Ramos'),(121,'Isabel Santos'),(53,'Isabel Sison'),(14,'Isabel Soriano'),(100,'Jaime Abad'),(39,'Jaime Dela Cruz'),(89,'Jaime Navarro'),(96,'Jaime Ramos'),(118,'Jaime Soriano'),(21,'Josefa Garcia'),(55,'Josefa Gonzales'),(82,'Josefa Salazar'),(25,'Josefa Tolentino'),(19,'Lorenzo Gonzales'),(101,'Lorenzo Lazaro'),(151,'Lorenzo Lim'),(122,'Lorenzo Mendoza'),(127,'Lorenzo Mercado'),(120,'Lorenzo Rivera'),(139,'Lorenzo Salazar'),(15,'Lorenzo Sison'),(77,'Lucia Agbayani'),(143,'Lucia Bautista'),(32,'Lucia Gonzales'),(86,'Lucia Mendoza'),(41,'Lucia Ramos'),(48,'Luis Gonzales'),(149,'Luis Lacsamana'),(138,'Luis Manalo'),(80,'Luis Navarro'),(60,'Luis Sison'),(152,'Maribel Castillo'),(18,'Maribel Garcia'),(106,'Maribel Santos'),(44,'Maribel Tolentino'),(36,'Mateo Abad'),(52,'Mateo Bautista'),(45,'Mateo Domingo'),(17,'Mateo Tolentino'),(145,'Miguel Lim'),(57,'Miguel Mendoza'),(157,'Miguel Ocampo'),(24,'Miguel Reyes'),(154,'Miguel Soriano'),(26,'Natividad Alcantara'),(155,'Natividad Flores'),(64,'Natividad Lacsamana'),(81,'Natividad Ocampo'),(63,'Natividad Ramos'),(102,'Natividad Soriano'),(66,'Natividad Villanueva'),(105,'Nico Bautista'),(75,'Nico Lacsamana'),(109,'Nico Ocampo'),(144,'Nico Ramos'),(13,'Nico Rivera'),(136,'Rafael Agbayani'),(147,'Rafael Aquino'),(93,'Rafael Bautista'),(33,'Rafael Cruz'),(91,'Rafael Tolentino'),(50,'Reina Cruz'),(37,'Reina Garcia'),(113,'Reina Magbanua'),(107,'Reina Pascual'),(34,'Sofia Domingo'),(128,'Sofia Magbanua'),(38,'Sofia Navarro'),(92,'Sofia Ocampo'),(8,'Sofia Rivera'),(76,'Sofia Santos'),(79,'Teresa Flores'),(22,'Teresa Garcia'),(11,'Teresa Mercado'),(156,'Teresa Salazar'),(72,'Tomas Cruz'),(153,'Tomas Isidro'),(58,'Tomas Manalo'),(65,'Tomas Mendoza'),(141,'Victoria Agbayani'),(28,'Victoria Aquino'),(67,'Victoria Castillo'),(20,'Victoria Ocampo'),(68,'Victoria Villanueva');
/*!40000 ALTER TABLE `instructors` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `otp_audit_logs`
--

DROP TABLE IF EXISTS `otp_audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `otp_audit_logs` (
  `audit_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_type` enum('OTP Requested','OTP Verified','OTP Expired','Password Reset Completed','Application Email Verified') NOT NULL,
  `purpose` enum('application_verification','password_reset') NOT NULL,
  `otp_id` bigint(20) unsigned DEFAULT NULL,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `application_id` bigint(20) unsigned DEFAULT NULL,
  `target_email` varchar(254) DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`details`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`audit_id`),
  KEY `ix_otp_audit_event_created` (`event_type`,`created_at`),
  KEY `ix_otp_audit_user` (`user_id`,`created_at`),
  KEY `ix_otp_audit_application` (`application_id`,`created_at`),
  KEY `fk_otp_audit_otp` (`otp_id`),
  CONSTRAINT `fk_otp_audit_application` FOREIGN KEY (`application_id`) REFERENCES `student_applications` (`request_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_otp_audit_otp` FOREIGN KEY (`otp_id`) REFERENCES `email_otps` (`otp_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_otp_audit_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=45 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `otp_audit_logs`
--

LOCK TABLES `otp_audit_logs` WRITE;
/*!40000 ALTER TABLE `otp_audit_logs` DISABLE KEYS */;
INSERT INTO `otp_audit_logs` VALUES (11,'OTP Requested','application_verification',10,379,31,'jeffersonmichaelriosa07@gmail.com','127.0.0.1',NULL,'2026-12-09 09:44:50'),(12,'OTP Verified','application_verification',10,379,31,'jeffersonmichaelriosa07@gmail.com','127.0.0.1',NULL,'2026-12-09 09:45:28'),(13,'Application Email Verified','application_verification',10,379,31,'jeffersonmichaelriosa07@gmail.com','127.0.0.1',NULL,'2026-12-09 09:45:28');
/*!40000 ALTER TABLE `otp_audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `otp_rate_limits`
--

DROP TABLE IF EXISTS `otp_rate_limits`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `otp_rate_limits` (
  `rate_limit_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `purpose` enum('application_verification','password_reset') NOT NULL,
  `subject_hash` char(64) NOT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`rate_limit_id`),
  KEY `ix_otp_rate_limits_subject` (`purpose`,`subject_hash`,`created_at`),
  KEY `ix_otp_rate_limits_ip` (`purpose`,`ip_address`,`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=48 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `otp_rate_limits`
--

LOCK TABLES `otp_rate_limits` WRITE;
/*!40000 ALTER TABLE `otp_rate_limits` DISABLE KEYS */;
INSERT INTO `otp_rate_limits` VALUES (11,'password_reset','7d23fec0473d2b9b5d451097cb56684553c59a1946cd27f3fdff943f521c0012','127.0.0.1','2026-12-09 08:43:35'),(16,'application_verification','174c6e4f192021ee865137b621e26577e5ea7b0695d90707299598c0cc395473','127.0.0.1','2026-12-09 09:44:50');
/*!40000 ALTER TABLE `otp_rate_limits` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `profile_edit_requests`
--

DROP TABLE IF EXISTS `profile_edit_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `profile_edit_requests` (
  `edit_request_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint(20) unsigned NOT NULL,
  `changes` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`changes`)),
  `status` enum('pending','granted','rejected') NOT NULL DEFAULT 'pending',
  `rejection_reason` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `reviewed_at` datetime DEFAULT NULL,
  `reviewed_by_user_id` bigint(20) unsigned DEFAULT NULL,
  `pending_application_id` bigint(20) unsigned GENERATED ALWAYS AS (if(`status` = 'pending',`application_id`,NULL)) STORED,
  PRIMARY KEY (`edit_request_id`),
  UNIQUE KEY `uq_pending_profile_edit` (`pending_application_id`),
  KEY `ix_profile_edits_status` (`status`,`edit_request_id`),
  KEY `fk_profile_edit_application` (`application_id`),
  KEY `fk_profile_edit_reviewer` (`reviewed_by_user_id`),
  CONSTRAINT `fk_profile_edit_application` FOREIGN KEY (`application_id`) REFERENCES `student_applications` (`request_id`),
  CONSTRAINT `fk_profile_edit_reviewer` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `users` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `profile_edit_requests`
--

LOCK TABLES `profile_edit_requests` WRITE;
/*!40000 ALTER TABLE `profile_edit_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `profile_edit_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `programs`
--

DROP TABLE IF EXISTS `programs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `programs` (
  `program_id` varchar(10) NOT NULL,
  `program_code` varchar(12) NOT NULL,
  `program_name` varchar(120) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`program_id`),
  UNIQUE KEY `uq_program_code` (`program_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `programs`
--

LOCK TABLES `programs` WRITE;
/*!40000 ALTER TABLE `programs` DISABLE KEYS */;
INSERT INTO `programs` VALUES ('01382aeb48','BSBA-FM','Bachelor of Science in Business Administration - Major in Financial Management',1),('1d06033cbf','BSBA-HRM','Bachelor of Science in Business Administration - Major in Human Resources Management',1),('8b5621d6ea','BSP','Bachelor of Science in Psychology',1),('c0d96619fc','BSBA-MM','Bachelor of Science in Business Administration - Major in Marketing Management',1),('CS-02','BSCS','Bachelor of Science in Computer Science',1),('IT-03','BSIT','Bachelor of Science in Information Technology',1);
/*!40000 ALTER TABLE `programs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `reference_checklists`
--

DROP TABLE IF EXISTS `reference_checklists`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `reference_checklists` (
  `checklist_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `program_id` varchar(10) NOT NULL,
  `source_file` varchar(100) NOT NULL,
  `source_sha256` char(64) NOT NULL,
  `credit_threshold_basis` enum('passed','attempted') NOT NULL DEFAULT 'attempted',
  `imported_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`checklist_id`),
  UNIQUE KEY `uq_reference_program` (`program_id`),
  CONSTRAINT `reference_checklists_ibfk_1` FOREIGN KEY (`program_id`) REFERENCES `programs` (`program_id`)
) ENGINE=InnoDB AUTO_INCREMENT=83 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `reference_checklists`
--

LOCK TABLES `reference_checklists` WRITE;
/*!40000 ALTER TABLE `reference_checklists` DISABLE KEYS */;
INSERT INTO `reference_checklists` VALUES (1,'CS-02','BSCS-CHECKLIST.xlsx','591db3ed8814d8040b52d0f60738fb35062e378c6a9ebc9c2b39e7dbc4a90d5e','attempted','2026-12-07 02:47:30'),(2,'IT-03','BSIT-CHECKLIST.xlsx','61bba030b0967751160c99198a9c32126a7e7b6a632b4f3f4941cf59bd81bc76','attempted','2026-12-07 02:47:30');
/*!40000 ALTER TABLE `reference_checklists` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `rooms`
--

DROP TABLE IF EXISTS `rooms`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `rooms` (
  `room_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `room_number` varchar(100) NOT NULL,
  `room_name` varchar(160) DEFAULT NULL,
  `is_laboratory` tinyint(1) NOT NULL DEFAULT 0,
  `allowed_programs` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`allowed_programs`)),
  `allowed_course_categories` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`allowed_course_categories`)),
  `kiosk_secret_key` varchar(12) DEFAULT NULL,
  `kiosk_key_hash` varchar(255) DEFAULT NULL,
  `kiosk_key_updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`room_id`),
  UNIQUE KEY `room_number` (`room_number`)
) ENGINE=InnoDB AUTO_INCREMENT=109 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `rooms`
--

LOCK TABLES `rooms` WRITE;
/*!40000 ALTER TABLE `rooms` DISABLE KEYS */;
INSERT INTO `rooms` VALUES (3,'111',NULL,0,NULL,NULL,'YZH3HLEXP2SM','$2y$10$sxfXf8MSfvv4E38Z5LR.m.AtWFLibOk8wum9GZcvZQxv37fFxOU6C','2026-12-09 19:42:24'),(4,'112',NULL,0,NULL,NULL,'99NE6W2G4ZHP','$2y$10$Tln6uyGFfrOkVC7ylu6rD.lugKFYY1X.hUmLtcGjTdE9FR6O1PdPe','2026-12-09 19:42:24'),(5,'113',NULL,0,NULL,NULL,'FRC9Y43R4ML9','$2y$10$cLP3nyRW2YLUIUQjlwpj9u7GClJd6NcIbEJgnYn.8W.U9JxW.Vnay','2026-12-09 19:42:24'),(6,'114',NULL,0,NULL,NULL,'PN32FWZ56FP7','$2y$10$FtDN.98RSnPXjBfxenHdrOdDVt0oDCG4z40o/zySKicGCoqZ5lfqm','2026-12-09 19:42:24'),(7,'115',NULL,0,NULL,NULL,'7SELQLVMWPLU','$2y$10$7DsM6p87XCQZ82wqCfNCUefL/ahV.YunVdQZOYzczLPcMCSgo3sfi','2026-12-09 19:42:24'),(8,'121',NULL,0,NULL,NULL,'USRYUSJ8QT9Q','$2y$10$yrCse7IVDmokjoRzQ8xXBOL7G2uGT4wt/1rOL2FKzQpgvtX0NsiNu','2026-12-09 19:42:24'),(9,'122',NULL,0,NULL,NULL,'JKZ5L2LDAR7U','$2y$10$ssYluX/8NeD5tqafMuKJcOWEnzXZH6DQWcFqz8J1lSJXsQEehYmyW','2026-12-09 19:42:24'),(10,'123',NULL,0,NULL,NULL,'G4EX252RQMRJ','$2y$10$uSpsqkwmWTxsmESyAt9FBeKDKHN7SC2tvoYBcqn0w51d0n6KmYQFK','2026-12-09 19:42:24'),(11,'124',NULL,0,NULL,NULL,'VMAD2FXKT6DT','$2y$10$6p6sisDObT.dkx82WVn63exHT7K.PbE0.ebLNOvWfrn1hNDrE9AXG','2026-12-09 19:42:24'),(12,'125',NULL,0,NULL,NULL,'7AHTEHB4SDWG','$2y$10$fsDxLlxbjuW7.krCCfJZtet5B5ZsZWMfFmUuFmIk4L3ng6ReU5BPS','2026-12-09 19:42:24'),(13,'211',NULL,0,NULL,NULL,'CAK62MUCATC2','$2y$10$zFTBA1XWIbhjB2TgBE0QceIYMXT.isSoDHWRQGjE5hhhCYf0kX2/K','2026-12-09 19:42:24'),(14,'212',NULL,0,NULL,NULL,'LKZU76UCX7VP','$2y$10$SXVOIjZMznDasV8jLPgxS.nMa3/W1xBdHixfceLQ2bli8T.kxBLHC','2026-12-09 19:42:24'),(15,'213','Science Laboratory',1,NULL,NULL,'MY49XT8KXWXM','$2y$10$FDVKsQ2oQGSdxQOT2HmRXO/.6RRw2K31GPddQrzmBhEdxD960ez/.','2026-12-09 19:42:24'),(16,'214','Science Laboratory',1,NULL,NULL,'4L462D64J3DL','$2y$10$hYq5HdbwqpDrraCNzm5vH.Rmd8hvxRQgl9ClCGwkyD.FVtU7qsNnC','2026-12-09 19:42:24'),(17,'215',NULL,0,NULL,NULL,'4PN5JW2UAYEM','$2y$10$0nBShoxF/5z2OihykHN8ReqIRYUtY.SHZoUhY8J2Svlar.NtH2/oS','2026-12-09 19:42:25'),(18,'221',NULL,0,NULL,NULL,'TSUFTJHW7WFU','$2y$10$y7hcDoZC/MBs.fEOromRH.AaF4yOuCut7ry6RzPe14QjfNxX8s30a','2026-12-09 19:42:25'),(19,'222',NULL,0,NULL,NULL,'2DUAEBHQSQHX','$2y$10$q4YVqhotaDoAkYuzCG0RneYMFXZ9VGSR3.hrofzCQiBqXcR3iMFw.','2026-12-09 19:42:25'),(20,'223',NULL,0,NULL,NULL,'QEPCJXUJVKFD','$2y$10$BYc78KndE4mah.nZA26X8uzqoXnia3VPzfJ0Bd90FKwMiqKCSqkfi','2026-12-09 19:42:25'),(21,'224',NULL,0,NULL,NULL,'KLQ8XEFLA7CD','$2y$10$JBW59w3CImdv0dmOly3JDuGaq24vM.Tp2HHwZAvbgt90MOlTprnf.','2026-12-09 19:42:25'),(22,'225',NULL,0,NULL,NULL,'F3EAJ952RA4N','$2y$10$bdCuAnPxP1NxSvWdL.TcrObeUxpIzCumdvkF09TmcQwLsn8iXXSSi','2026-12-09 19:42:25'),(23,'311',NULL,0,NULL,NULL,'9LRSC9BPUWUZ','$2y$10$PY0muvJ7ICr3BPeDdkUa7.rUQeWd3pe2mqyqQD18XO6YuW4In8F0O','2026-12-09 19:42:25'),(24,'312',NULL,0,NULL,NULL,'VS4WPARFPGCY','$2y$10$CXqBFnXtqn08nf/YLziClu55CJtfb.dFNYMgmCVV9Jxq1YYCAJPDy','2026-12-09 19:42:25'),(25,'313','Audio Visual Room (AVR)',0,NULL,NULL,'U2P22NBBGS28','$2y$10$onhFyI0kYIKRyPKYpvV4m.FJ6YCCuBOkvUE5dCk/3zpaUSAh6EZCe','2026-12-09 19:42:25'),(26,'314A',NULL,0,NULL,NULL,'B2KSADCZW3EP','$2y$10$Yc6cc7h4R6agv2qQQgtH9Ofjuaglq5R9rDDGINypa/5EFZpbKd6AW','2026-12-09 19:42:25'),(27,'314B',NULL,0,NULL,NULL,'GXA3XPBBV8C9','$2y$10$/mU/Flom8ncMYsbvMA54H.GG69madtGZNRL3apGR0Dek3mMoMMo.a','2026-12-09 19:42:25'),(28,'315','HM Lab',1,NULL,NULL,'Z6KGPMNNDXYS','$2y$10$8jXVGsHKyFn6BgDQjJ3HM.Fy9R8j1VMkI0DlQr9jWBsFIy2o4r9Xe','2026-12-09 19:42:25'),(29,'321',NULL,0,NULL,NULL,'NVPXZFVD9PYQ','$2y$10$UbN3ycKzHsSDgOzTnv/FXO5vgfO.B1ZtoQZAOvyTNXnvIpunYlDLG','2026-12-09 19:42:25'),(30,'322A','Computer Laboratory 1 (CL1)',1,NULL,NULL,'BDMSZ7ADGQ26','$2y$10$mc8avLI6i4otU.96Cjh2d.ROcZWCdW0q.nmRD5hQlcfx4LyDVGGk6','2026-12-09 19:42:25'),(31,'322B','Computer Laboratory 2 (CL2)',1,NULL,NULL,'T8TVR5DU7SQJ','$2y$10$ZJ1xbfmKvwuwerrtGyl0befXSqwk8D8XKKC2JYYx9y6nS9sWlskvG','2026-12-09 19:42:25'),(32,'323A','Computer Laboratory 3 (CL3)',1,NULL,NULL,'G9HSD7MYC8T8','$2y$10$d/zWdo2UYOP8JTTTGCBtyedOZGLG25QA8cOsH.Rw0OVrOHJ7dbaqu','2026-12-09 19:42:25'),(33,'323B','Computer Laboratory 4 (CL4)',1,NULL,NULL,'FFD3ZJQR56J2','$2y$10$tEnH55Uysx4hyp6vol0djOt/rUDoAG3990ttzCuRaomkhuhlbHbFW','2026-12-09 19:42:25'),(34,'324',NULL,0,NULL,NULL,'XN74GU4EPLWR','$2y$10$Ta2GtWMbThHu7WITiH5Yte3W2HScH.vmewJXmHHUp0gjPjZZMEcWi','2026-12-09 19:42:25'),(35,'325',NULL,0,NULL,NULL,'CT8EPVAX3AZ4','$2y$10$dYZs8/jgjCn/GxR8B4DJh.w1KnZTOFdOMq7BNF2nzOxqQxlRnBjuu','2026-12-09 19:42:26'),(36,'331',NULL,0,NULL,NULL,'2WNHK9FVEHJK','$2y$10$0AC3o7CVn/pRp9gb8WwTa.AeV54akl2JJRSLDKo8LuvfzouE0J5.m','2026-12-09 19:42:26'),(37,'332',NULL,0,NULL,NULL,'EBXC3EF6W2CA','$2y$10$diE3AphKOEECbcc3B8A.FO0rXNhIHVisjeCRP37KqBIOxI0RyIYAi','2026-12-09 19:42:26'),(38,'333A',NULL,0,NULL,NULL,'QFK2VUMBNJNP','$2y$10$ddimvgKx5HNnDX/23e4crOS9mIp/N.sWWootoekQQpcAjuv1q5Mw6','2026-12-09 19:42:26'),(39,'333B',NULL,0,NULL,NULL,'2NGQFKXMGMUD','$2y$10$qVh0MDP2VJmBfzDUvF.vTebac1EvrcHgN9bJ/134vHxMPMSiBAKlK','2026-12-09 19:42:26'),(40,'334A',NULL,0,NULL,NULL,'GHPX5KTTCTTE','$2y$10$YFQqC2/62yvrtKheTjoCiuSk8GoQuL6A/y/sMMz5mbQI2ziY3Ephu','2026-12-09 19:42:26'),(41,'334B',NULL,0,NULL,NULL,'JN4YNHZQUBA4','$2y$10$X.4m9qSAU.7R2F18QtkvbuptH9gFf/s5GvZh.PSBtVmCLfO.PeJg2','2026-12-09 19:42:26'),(42,'335',NULL,0,NULL,NULL,'3C8QK5MKBU36','$2y$10$k7mIjswltEiQN6AEoKlfq.hm6QpdhCOcllDx4GpOhASIxNsUyz51S','2026-12-09 19:42:26'),(43,'341A',NULL,0,NULL,NULL,'W2C3HVY9FA9Y','$2y$10$ribdjyJDXcp2PN4P4ZxSH..rAxZph6ZQZQJufDoDtzf5jtLERrKiW','2026-12-09 19:42:26'),(44,'341B',NULL,0,NULL,NULL,'GF5495WPF2HW','$2y$10$MxVNlxTlwfpeKbOtI.4PJeq.1AwKYBmVwMLifZmXHN9oCcilSjgw6','2026-12-09 19:42:26'),(45,'342A',NULL,0,NULL,NULL,'EJTVV5LK7JKZ','$2y$10$c0/buiqy60K8ccdHyF5KKepkypdG7gRHkAqlsy69Gqvaz0unq9Rni','2026-12-09 19:42:26'),(46,'342B',NULL,0,NULL,NULL,'7MW46E6Y8PTV','$2y$10$iBm190oj0xp3MqeCdvNu.O0kfUGrIQCn.ikOdV88CE9jfandRZxi2','2026-12-09 19:42:26'),(47,'343A',NULL,0,NULL,NULL,'FX59H3T2ZBW7','$2y$10$X0ccHnmj3mcb4nuMGQm3eeEJrf..YVO.7bhwUjWdkwz.JVen21ZRq','2026-12-09 19:42:26'),(48,'343B',NULL,0,NULL,NULL,'NF97Q2YRX26F','$2y$10$M70MEmtNxcDshaLyQ0yfY.K8EQXVxcSjB5nUyr.vf.OE.wkeKH2aC','2026-12-09 19:42:26'),(49,'344',NULL,0,NULL,NULL,'RGT9GC3KVAAE','$2y$10$kHDcf5lNYt/GnNk/MNeace1o3QfMFjoKbMaEjZJfjuFLEZhOsS1Tu','2026-12-09 19:42:26'),(50,'345',NULL,0,NULL,NULL,'F4P2YW4H43XT','$2y$10$l/aqDfppA6c1JnpHL6M1/eES.ywYk2KEr8zrJtZxVPa1csTua3JiS','2026-12-09 19:42:26'),(51,'351',NULL,0,NULL,NULL,'UXWPLBUUEWTM','$2y$10$Y0IfIBxVKcAVtEsk0SFEVOkLNJ09B5e9jivAEqUnHpGD.Y0HJdpQK','2026-12-09 19:42:26'),(52,'352',NULL,0,NULL,NULL,'VDTT98XGPKL8','$2y$10$UsWisFiUz2.Yi5TyE5ot8.CVtCew1UimgfMJwg4j6cg4miX1pB7vy','2026-12-09 19:42:27'),(53,'353',NULL,0,NULL,NULL,'PAP9VH5RX25L','$2y$10$RkIcQVvBscSMbUzJIGaAtee.qlSxKgVhQGguNEa5nR.T.BAEFN5RW','2026-12-09 19:42:27'),(54,'354',NULL,0,NULL,NULL,'G44NYQMUL5KT','$2y$10$5j7167EFED0w88edtWhk4enr56gG2nReTZWZhNM6OSDz79xgtq7X6','2026-12-09 19:42:27'),(55,'355',NULL,0,NULL,NULL,'HQCACGBGKTGK','$2y$10$h9EqqxiFLwFgf2czThET0O8bSN7M4FT6wLmEAuR6sR62liXOWBo2K','2026-12-09 19:42:27'),(56,'356',NULL,0,NULL,NULL,'R9X3UZMJDCQ2','$2y$10$vQ1jxaiH7jkTBUhyI0f/7e4Q2wUNv62NwdSosaWpHIuyeMHyacbVq','2026-12-09 19:42:27'),(57,'357',NULL,0,NULL,NULL,'UBTKDP9Q6J6R','$2y$10$HLASUxohHDjg6QAEc5W4fuuIrd7D3GX3fjWRuLjBOijAVO421b8hm','2026-12-09 19:42:27'),(58,'358',NULL,0,NULL,NULL,'52PGVJBSQF4E','$2y$10$a1dQfJdRMbP.NXStstw8OeiUcgu19v8JQRy3q02fB40ce8vT4fEpy','2026-12-09 19:42:27'),(59,'359',NULL,0,NULL,NULL,'TJ2NW9AD5Y2F','$2y$10$wRjZTVa6EklDDrEfGTKDW.widT9yTzH0GYLQjHsjOWEfLFAuI0dpG','2026-12-09 19:42:27');
/*!40000 ALTER TABLE `rooms` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `scheduling_lock`
--

DROP TABLE IF EXISTS `scheduling_lock`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `scheduling_lock` (
  `lock_id` tinyint(3) unsigned NOT NULL,
  PRIMARY KEY (`lock_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `scheduling_lock`
--

LOCK TABLES `scheduling_lock` WRITE;
/*!40000 ALTER TABLE `scheduling_lock` DISABLE KEYS */;
INSERT INTO `scheduling_lock` VALUES (1);
/*!40000 ALTER TABLE `scheduling_lock` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `schema_migrations`
--

DROP TABLE IF EXISTS `schema_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `schema_migrations` (
  `migration_id` varchar(100) NOT NULL,
  PRIMARY KEY (`migration_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `schema_migrations`
--

LOCK TABLES `schema_migrations` WRITE;
/*!40000 ALTER TABLE `schema_migrations` DISABLE KEYS */;
INSERT INTO `schema_migrations` VALUES ('existing-students-bscs');
/*!40000 ALTER TABLE `schema_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sections`
--

DROP TABLE IF EXISTS `sections`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `sections` (
  `section_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `program_id` varchar(10) NOT NULL,
  `year_level` tinyint(3) unsigned NOT NULL,
  `section_letter` char(1) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `active_section_letter` char(1) GENERATED ALWAYS AS (if(`is_active`,`section_letter`,NULL)) STORED,
  PRIMARY KEY (`section_id`),
  UNIQUE KEY `uq_active_section` (`program_id`,`year_level`,`active_section_letter`),
  CONSTRAINT `sections_ibfk_1` FOREIGN KEY (`program_id`) REFERENCES `programs` (`program_id`),
  CONSTRAINT `CONSTRAINT_1` CHECK (`year_level` between 1 and 4)
) ENGINE=InnoDB AUTO_INCREMENT=540 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sections`
--

LOCK TABLES `sections` WRITE;
/*!40000 ALTER TABLE `sections` DISABLE KEYS */;
INSERT INTO `sections` VALUES (2,'IT-03',3,'B',0,NULL),(16,'CS-02',1,'A',0,NULL),(17,'CS-02',2,'D',0,NULL),(222,'CS-02',1,'A',0,NULL),(225,'CS-02',1,'B',0,NULL),(226,'CS-02',1,'C',0,NULL),(227,'CS-02',1,'D',0,NULL),(398,'CS-02',1,'C',1,'C'),(399,'CS-02',1,'A',1,'A'),(400,'CS-02',1,'B',1,'B');
/*!40000 ALTER TABLE `sections` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `student_application_files`
--

DROP TABLE IF EXISTS `student_application_files`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `student_application_files` (
  `file_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint(20) unsigned NOT NULL,
  `file_kind` varchar(40) NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `storage_name` char(36) NOT NULL,
  `mime_type` varchar(30) NOT NULL,
  `size_bytes` int(10) unsigned NOT NULL,
  PRIMARY KEY (`file_id`),
  UNIQUE KEY `uq_application_file_kind` (`request_id`,`file_kind`),
  UNIQUE KEY `uq_application_storage_name` (`storage_name`),
  CONSTRAINT `fk_application_file_request` FOREIGN KEY (`request_id`) REFERENCES `student_applications` (`request_id`)
) ENGINE=InnoDB AUTO_INCREMENT=128 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `student_application_files`
--

LOCK TABLES `student_application_files` WRITE;
/*!40000 ALTER TABLE `student_application_files` DISABLE KEYS */;
INSERT INTO `student_application_files` VALUES (121,31,'birth_certificate','TAN_DAY1_TOPIC1.pdf','1ac557cdd3553315439c9bc2748b26de.pdf','application/pdf',1226757),(122,31,'good_moral_certificate','TAN_DAY1_TOPIC1.pdf','e9eda8cdcff5a40b2d9c696094fa1cb3.pdf','application/pdf',1226757),(123,31,'medical_certificate','TAN_DAY1_TOPIC1.pdf','11cbfb53e4872446cb499356ee55423e.pdf','application/pdf',1226757),(124,31,'application_photo','20240823-1401120121_too_chill_to_kill.jpg','0b565b42f6e348b0b92ea680ab684df9.jpg','image/jpeg',134641),(125,31,'processing_fee_receipt','lasing.JPG','e61554e232fbf322132d767db746f3c8.jpg','image/jpeg',50753);
/*!40000 ALTER TABLE `student_application_files` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `student_applications`
--

DROP TABLE IF EXISTS `student_applications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `student_applications` (
  `request_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `first_name` varchar(80) NOT NULL,
  `last_name` varchar(80) NOT NULL,
  `date_of_birth` date NOT NULL,
  `email` varchar(254) NOT NULL,
  `email_verified_at` datetime DEFAULT NULL,
  `phone` varchar(40) NOT NULL,
  `program_id` varchar(10) NOT NULL,
  `year_level` tinyint(3) unsigned NOT NULL DEFAULT 1,
  `application_details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`application_details`)),
  `request_status` enum('pending','approved','rejected','revision_required') NOT NULL DEFAULT 'pending',
  `review_note` varchar(500) DEFAULT NULL,
  `reviewed_by_user_id` bigint(20) unsigned DEFAULT NULL,
  `created_user_id` bigint(20) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `reviewed_at` datetime DEFAULT NULL,
  `open_email` varchar(254) GENERATED ALWAYS AS (if(`request_status` in ('pending','approved','revision_required'),`email`,NULL)) STORED,
  `revision_reasons` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`revision_reasons`)),
  `revision_number` int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`request_id`),
  UNIQUE KEY `uq_application_open_email` (`open_email`),
  UNIQUE KEY `uq_application_created_user` (`created_user_id`),
  KEY `ix_application_status_created` (`request_status`,`created_at`),
  KEY `fk_application_program` (`program_id`),
  KEY `fk_application_reviewer` (`reviewed_by_user_id`),
  CONSTRAINT `fk_application_program` FOREIGN KEY (`program_id`) REFERENCES `programs` (`program_id`),
  CONSTRAINT `fk_application_reviewer` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `fk_application_student` FOREIGN KEY (`created_user_id`) REFERENCES `users` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=66 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `student_applications`
--

LOCK TABLES `student_applications` WRITE;
/*!40000 ALTER TABLE `student_applications` DISABLE KEYS */;
INSERT INTO `student_applications` VALUES (31,'Jefferson Michael','Tan','2004-12-15','jeffersonmichaelriosa07@gmail.com','2026-12-09 18:02:33','09636614632','CS-02',1,'{\"middle_name\":\"Riosa\",\"sex\":\"Male\",\"place_of_birth\":\"asd\",\"permanent_address\":\"asd\",\"civil_status\":\"Single\",\"citizenship\":\"asd\",\"religion\":\"asd\",\"height_cm\":\"123\",\"weight_kg\":\"123\",\"father_name\":\"asd\",\"father_occupation\":\"asd\",\"mother_name\":\"asd\",\"mother_occupation\":\"asd\",\"language_dialect\":\"asd\",\"emergency_contact_person\":\"asd\",\"emergency_contact_no\":\"09123456789\",\"emergency_contact_address\":\"asd\",\"elementary_school\":\"asd\",\"elementary_year_graduated\":\"1234\",\"junior_high_school\":\"asd\",\"junior_high_school_year_graduated\":\"1234\",\"senior_high_school\":\"asd\",\"senior_high_school_year_graduated\":\"1234\",\"shs_strand\":\"TVL\",\"award_1\":\"asd\",\"award_2\":\"asd\",\"award_3\":\"asd\",\"award_4\":\"asd\",\"award_5\":\"asd\",\"special_skills\":\"asdasdasd\",\"reference_1_name\":\"asd\",\"reference_1_contact\":\"09123456789\",\"reference_2_name\":\"asd\",\"reference_2_contact\":\"09123456789\",\"reference_3_name\":\"asd\",\"reference_3_contact\":\"09123456798\",\"second_program_id\":\"IT-03\",\"third_program_id\":\"8b5621d6ea\"}','approved','Congratulations and Welcome to EduTrack University!',2,379,'2026-12-09 10:02:33','2026-12-09 18:09:44','jeffersonmichaelriosa07@gmail.com',NULL,1),(35,'Mateo','Reyes','2007-03-14','mateoreyes.bscs01@example.edu.ph','2026-12-09 19:29:23','09171000001','CS-02',1,'{\"middle_name\":\"Cruz\",\"sex\":\"Male\",\"place_of_birth\":\"Silang, Cavite\",\"permanent_address\":\"Blk 4 Lot 12, Brgy. Biga 1, Silang, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"171\",\"weight_kg\":\"64\",\"father_name\":\"Roberto Reyes\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Cruz Reyes\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Cruz Reyes\",\"emergency_contact_no\":\"09182000001\",\"emergency_contact_address\":\"Blk 4 Lot 12, Brgy. Biga 1, Silang, Cavite\",\"elementary_school\":\"Silang Central Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Silang National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Cavite State University Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With High Honors (Grade 12)\",\"award_2\":\"Best in Computer Programming 1\",\"special_skills\":\"Programming, Web Design, Problem Solving\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000001\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000001\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000001\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,421,'2026-12-09 11:29:23','2026-12-09 19:29:23','mateoreyes.bscs01@example.edu.ph',NULL,0),(36,'Sofia','Mendoza','2007-06-22','sofiamendoza.bscs02@example.edu.ph','2026-12-09 19:29:23','09171000002','CS-02',1,'{\"middle_name\":\"Santos\",\"sex\":\"Female\",\"place_of_birth\":\"Dasmarinas, Cavite\",\"permanent_address\":\"Unit 8, Phase 2, Brgy. Salitran, Dasmarinas, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"158\",\"weight_kg\":\"50\",\"father_name\":\"Roberto Mendoza\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Santos Mendoza\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Santos Mendoza\",\"emergency_contact_no\":\"09182000002\",\"emergency_contact_address\":\"Unit 8, Phase 2, Brgy. Salitran, Dasmarinas, Cavite\",\"elementary_school\":\"Dasmarinas Elementary School 1\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Dasmarinas Integrated High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Dasmarinas Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"2nd Place Regional Coding Challenge\",\"special_skills\":\"Graphic Design, Video Editing, Technical Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000002\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000002\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000002\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,422,'2026-12-09 11:29:23','2026-12-09 19:29:23','sofiamendoza.bscs02@example.edu.ph',NULL,0),(37,'Gabriel','Bautista','2006-11-05','gabrielbautista.bscs03@example.edu.ph','2026-12-09 19:29:23','09171000003','CS-02',1,'{\"middle_name\":\"Dela Cruz\",\"sex\":\"Male\",\"place_of_birth\":\"Imus, Cavite\",\"permanent_address\":\"Lot 19, Brgy. Tanzang Luma 3, Imus, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"175\",\"weight_kg\":\"68\",\"father_name\":\"Roberto Bautista\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Dela Cruz Bautista\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Dela Cruz Bautista\",\"emergency_contact_no\":\"09182000003\",\"emergency_contact_address\":\"Lot 19, Brgy. Tanzang Luma 3, Imus, Cavite\",\"elementary_school\":\"Imus Pilot Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Imus National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"General Juan Castaneda Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"TVL\",\"award_1\":\"With Highest Honors (Grade 12)\",\"award_2\":\"1st Place Division Math Olympiad\",\"special_skills\":\"Public Speaking, Leadership, Logical Analysis\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000003\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000003\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000003\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,423,'2026-12-09 11:29:23','2026-12-09 19:29:23','gabrielbautista.bscs03@example.edu.ph',NULL,0),(38,'Isabella','Villanueva','2007-01-19','isabellavillanueva.bscs04@example.edu.ph','2026-12-09 19:29:23','09171000004','CS-02',1,'{\"middle_name\":\"Garcia\",\"sex\":\"Female\",\"place_of_birth\":\"Bacoor, Cavite\",\"permanent_address\":\"No. 45 Molino Blvd., Brgy. Molino 2, Bacoor, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"161\",\"weight_kg\":\"52\",\"father_name\":\"Roberto Villanueva\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Garcia Villanueva\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Garcia Villanueva\",\"emergency_contact_no\":\"09182000004\",\"emergency_contact_address\":\"No. 45 Molino Blvd., Brgy. Molino 2, Bacoor, Cavite\",\"elementary_school\":\"Bacoor Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Bacoor National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Bacoor City Senior High School - Dulong Bayan\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"Best Capstone Research Paper\",\"special_skills\":\"Algorithm Design, Mathematics, Teamwork\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000004\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000004\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000004\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,424,'2026-12-09 11:29:23','2026-12-09 19:29:23','isabellavillanueva.bscs04@example.edu.ph',NULL,0),(39,'Lucas','Aquino','2006-09-28','lucasaquino.bscs05@example.edu.ph','2026-12-09 19:29:23','09171000005','CS-02',1,'{\"middle_name\":\"Ramos\",\"sex\":\"Male\",\"place_of_birth\":\"Tagaytay, Cavite\",\"permanent_address\":\"Km 58 Aguinaldo Hwy, Brgy. Sungay West, Tagaytay, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"169\",\"weight_kg\":\"61\",\"father_name\":\"Roberto Aquino\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Ramos Aquino\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Ramos Aquino\",\"emergency_contact_no\":\"09182000005\",\"emergency_contact_address\":\"Km 58 Aguinaldo Hwy, Brgy. Sungay West, Tagaytay, Cavite\",\"elementary_school\":\"Tagaytay Central School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Tagaytay City Science National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Tagaytay City Science National High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"Academic Excellence Awardee\",\"award_2\":\"Top 3 STEM Strand Graduate\",\"special_skills\":\"Database Design, Troubleshooting, Creative Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000005\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000005\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000005\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,425,'2026-12-09 11:29:23','2026-12-09 19:29:23','lucasaquino.bscs05@example.edu.ph',NULL,0),(40,'Chloe','Castillo','2007-04-11','chloecastillo.bscs06@example.edu.ph','2026-12-09 19:29:23','09171000006','CS-02',1,'{\"middle_name\":\"Torres\",\"sex\":\"Female\",\"place_of_birth\":\"General Trias, Cavite\",\"permanent_address\":\"Blk 7 Lot 3, Brgy. Manggahan, General Trias, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"156\",\"weight_kg\":\"48\",\"father_name\":\"Roberto Castillo\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Torres Castillo\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Torres Castillo\",\"emergency_contact_no\":\"09182000006\",\"emergency_contact_address\":\"Blk 7 Lot 3, Brgy. Manggahan, General Trias, Cavite\",\"elementary_school\":\"Silang Central Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Silang National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Cavite State University Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"GAS\",\"award_1\":\"With High Honors (Grade 12)\",\"award_2\":\"Best in Computer Programming 1\",\"special_skills\":\"Programming, Web Design, Problem Solving\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000006\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000006\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000006\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,426,'2026-12-09 11:29:23','2026-12-09 19:29:23','chloecastillo.bscs06@example.edu.ph',NULL,0),(41,'Liam','Ocampo','2007-08-03','liamocampo.bscs07@example.edu.ph','2026-12-09 19:29:23','09171000007','CS-02',1,'{\"middle_name\":\"Navarro\",\"sex\":\"Male\",\"place_of_birth\":\"Trece Martires, Cavite\",\"permanent_address\":\"Phase 1 Lot 24, Brgy. San Agustin, Trece Martires, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"174\",\"weight_kg\":\"70\",\"father_name\":\"Roberto Ocampo\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Navarro Ocampo\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Navarro Ocampo\",\"emergency_contact_no\":\"09182000007\",\"emergency_contact_address\":\"Phase 1 Lot 24, Brgy. San Agustin, Trece Martires, Cavite\",\"elementary_school\":\"Dasmarinas Elementary School 1\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Dasmarinas Integrated High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Dasmarinas Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"2nd Place Regional Coding Challenge\",\"special_skills\":\"Graphic Design, Video Editing, Technical Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000007\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000007\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000007\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,427,'2026-12-09 11:29:23','2026-12-09 19:29:23','liamocampo.bscs07@example.edu.ph',NULL,0),(42,'Hannah','Soriano','2006-12-17','hannahsoriano.bscs08@example.edu.ph','2026-12-09 19:29:23','09171000008','CS-02',1,'{\"middle_name\":\"Flores\",\"sex\":\"Female\",\"place_of_birth\":\"Carmona, Cavite\",\"permanent_address\":\"No. 14 Governor Dr., Brgy. Maduya, Carmona, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"160\",\"weight_kg\":\"51\",\"father_name\":\"Roberto Soriano\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Flores Soriano\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Flores Soriano\",\"emergency_contact_no\":\"09182000008\",\"emergency_contact_address\":\"No. 14 Governor Dr., Brgy. Maduya, Carmona, Cavite\",\"elementary_school\":\"Imus Pilot Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Imus National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"General Juan Castaneda Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With Highest Honors (Grade 12)\",\"award_2\":\"1st Place Division Math Olympiad\",\"special_skills\":\"Public Speaking, Leadership, Logical Analysis\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000008\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000008\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000008\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,428,'2026-12-09 11:29:23','2026-12-09 19:29:23','hannahsoriano.bscs08@example.edu.ph',NULL,0),(43,'Ethan','De Leon','2007-02-26','ethandeleon.bscs09@example.edu.ph','2026-12-09 19:29:24','09171000009','CS-02',1,'{\"middle_name\":\"Morales\",\"sex\":\"Male\",\"place_of_birth\":\"Santa Rosa, Laguna\",\"permanent_address\":\"Blk 11 Lot 9, Brgy. Balibago, Santa Rosa, Laguna\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"178\",\"weight_kg\":\"73\",\"father_name\":\"Roberto De Leon\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Morales De Leon\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Morales De Leon\",\"emergency_contact_no\":\"09182000009\",\"emergency_contact_address\":\"Blk 11 Lot 9, Brgy. Balibago, Santa Rosa, Laguna\",\"elementary_school\":\"Bacoor Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Bacoor National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Bacoor City Senior High School - Dulong Bayan\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"TVL\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"Best Capstone Research Paper\",\"special_skills\":\"Algorithm Design, Mathematics, Teamwork\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000009\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000009\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000009\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,429,'2026-12-09 11:29:24','2026-12-09 19:29:24','ethandeleon.bscs09@example.edu.ph',NULL,0),(44,'Mia','Salazar','2007-05-09','miasalazar.bscs10@example.edu.ph','2026-12-09 19:29:24','09171000010','CS-02',1,'{\"middle_name\":\"Valdez\",\"sex\":\"Female\",\"place_of_birth\":\"Binan, Laguna\",\"permanent_address\":\"Lot 6, Brgy. Canlalay, Binan, Laguna\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"155\",\"weight_kg\":\"47\",\"father_name\":\"Roberto Salazar\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Valdez Salazar\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Valdez Salazar\",\"emergency_contact_no\":\"09182000010\",\"emergency_contact_address\":\"Lot 6, Brgy. Canlalay, Binan, Laguna\",\"elementary_school\":\"Tagaytay Central School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Tagaytay City Science National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Tagaytay City Science National High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"ABM\",\"award_1\":\"Academic Excellence Awardee\",\"award_2\":\"Top 3 STEM Strand Graduate\",\"special_skills\":\"Database Design, Troubleshooting, Creative Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000010\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000010\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000010\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,430,'2026-12-09 11:29:24','2026-12-09 19:29:24','miasalazar.bscs10@example.edu.ph',NULL,0),(45,'Noah','Mercado','2006-10-30','noahmercado.bscs11@example.edu.ph','2026-12-09 19:29:24','09171000011','CS-02',1,'{\"middle_name\":\"Pascual\",\"sex\":\"Male\",\"place_of_birth\":\"Silang, Cavite\",\"permanent_address\":\"No. 22 J.P. Rizal St., Brgy. Poblacion 3, Silang, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"172\",\"weight_kg\":\"66\",\"father_name\":\"Roberto Mercado\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Pascual Mercado\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Pascual Mercado\",\"emergency_contact_no\":\"09182000011\",\"emergency_contact_address\":\"No. 22 J.P. Rizal St., Brgy. Poblacion 3, Silang, Cavite\",\"elementary_school\":\"Silang Central Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Silang National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Cavite State University Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With High Honors (Grade 12)\",\"award_2\":\"Best in Computer Programming 1\",\"special_skills\":\"Programming, Web Design, Problem Solving\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000011\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000011\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000011\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,431,'2026-12-09 11:29:24','2026-12-09 19:29:24','noahmercado.bscs11@example.edu.ph',NULL,0),(46,'Zoe','Fernandez','2007-07-15','zoefernandez.bscs12@example.edu.ph','2026-12-09 19:29:24','09171000012','CS-02',1,'{\"middle_name\":\"Domingo\",\"sex\":\"Female\",\"place_of_birth\":\"Dasmarinas, Cavite\",\"permanent_address\":\"Blk 2 Lot 18, Brgy. Burol 1, Dasmarinas, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"162\",\"weight_kg\":\"54\",\"father_name\":\"Roberto Fernandez\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Domingo Fernandez\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Domingo Fernandez\",\"emergency_contact_no\":\"09182000012\",\"emergency_contact_address\":\"Blk 2 Lot 18, Brgy. Burol 1, Dasmarinas, Cavite\",\"elementary_school\":\"Dasmarinas Elementary School 1\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Dasmarinas Integrated High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Dasmarinas Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"2nd Place Regional Coding Challenge\",\"special_skills\":\"Graphic Design, Video Editing, Technical Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000012\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000012\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000012\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,432,'2026-12-09 11:29:24','2026-12-09 19:29:24','zoefernandez.bscs12@example.edu.ph',NULL,0),(47,'Daniel','Gutierrez','2007-01-08','danielgutierrez.bscs13@example.edu.ph','2026-12-09 19:29:24','09171000013','CS-02',1,'{\"middle_name\":\"Rivera\",\"sex\":\"Male\",\"place_of_birth\":\"Imus, Cavite\",\"permanent_address\":\"No. 88 Nueno Ave., Brgy. Poblacion 4, Imus, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"170\",\"weight_kg\":\"63\",\"father_name\":\"Roberto Gutierrez\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Rivera Gutierrez\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Rivera Gutierrez\",\"emergency_contact_no\":\"09182000013\",\"emergency_contact_address\":\"No. 88 Nueno Ave., Brgy. Poblacion 4, Imus, Cavite\",\"elementary_school\":\"Imus Pilot Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Imus National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"General Juan Castaneda Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"TVL\",\"award_1\":\"With Highest Honors (Grade 12)\",\"award_2\":\"1st Place Division Math Olympiad\",\"special_skills\":\"Public Speaking, Leadership, Logical Analysis\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000013\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000013\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000013\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,433,'2026-12-09 11:29:24','2026-12-09 19:29:24','danielgutierrez.bscs13@example.edu.ph',NULL,0),(48,'Avery','Dizon','2006-08-21','averydizon.bscs14@example.edu.ph','2026-12-09 19:29:24','09171000014','CS-02',1,'{\"middle_name\":\"Castro\",\"sex\":\"Female\",\"place_of_birth\":\"Bacoor, Cavite\",\"permanent_address\":\"Phase 3 Blk 5, Brgy. Queens Row East, Bacoor, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"159\",\"weight_kg\":\"49\",\"father_name\":\"Roberto Dizon\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Castro Dizon\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Castro Dizon\",\"emergency_contact_no\":\"09182000014\",\"emergency_contact_address\":\"Phase 3 Blk 5, Brgy. Queens Row East, Bacoor, Cavite\",\"elementary_school\":\"Bacoor Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Bacoor National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Bacoor City Senior High School - Dulong Bayan\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"Best Capstone Research Paper\",\"special_skills\":\"Algorithm Design, Mathematics, Teamwork\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000014\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000014\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000014\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,434,'2026-12-09 11:29:24','2026-12-09 19:29:24','averydizon.bscs14@example.edu.ph',NULL,0),(49,'Sebastian','Pineda','2007-03-29','sebastianpineda.bscs15@example.edu.ph','2026-12-09 19:29:24','09171000015','CS-02',1,'{\"middle_name\":\"Alvarez\",\"sex\":\"Male\",\"place_of_birth\":\"General Trias, Cavite\",\"permanent_address\":\"Lot 15, Brgy. Buenavista 2, General Trias, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"176\",\"weight_kg\":\"72\",\"father_name\":\"Roberto Pineda\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Alvarez Pineda\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Alvarez Pineda\",\"emergency_contact_no\":\"09182000015\",\"emergency_contact_address\":\"Lot 15, Brgy. Buenavista 2, General Trias, Cavite\",\"elementary_school\":\"Tagaytay Central School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Tagaytay City Science National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Tagaytay City Science National High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"Academic Excellence Awardee\",\"award_2\":\"Top 3 STEM Strand Graduate\",\"special_skills\":\"Database Design, Troubleshooting, Creative Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000015\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000015\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000015\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,435,'2026-12-09 11:29:24','2026-12-09 19:29:24','sebastianpineda.bscs15@example.edu.ph',NULL,0),(50,'Camila','Aguilar','2007-09-12','camilaaguilar.bscs16@example.edu.ph','2026-12-09 19:29:24','09171000016','CS-02',1,'{\"middle_name\":\"Santiago\",\"sex\":\"Female\",\"place_of_birth\":\"Cavite City, Cavite\",\"permanent_address\":\"No. 31 Dra. Salamanca St., Brgy. Caridad, Cavite City\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"157\",\"weight_kg\":\"50\",\"father_name\":\"Roberto Aguilar\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Santiago Aguilar\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Santiago Aguilar\",\"emergency_contact_no\":\"09182000016\",\"emergency_contact_address\":\"No. 31 Dra. Salamanca St., Brgy. Caridad, Cavite City\",\"elementary_school\":\"Silang Central Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Silang National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Cavite State University Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With High Honors (Grade 12)\",\"award_2\":\"Best in Computer Programming 1\",\"special_skills\":\"Programming, Web Design, Problem Solving\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000016\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000016\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000016\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,436,'2026-12-09 11:29:24','2026-12-09 19:29:24','camilaaguilar.bscs16@example.edu.ph',NULL,0),(51,'Julian','Manalo','2006-11-18','julianmanalo.bscs17@example.edu.ph','2026-12-09 19:29:24','09171000017','CS-02',1,'{\"middle_name\":\"Perez\",\"sex\":\"Male\",\"place_of_birth\":\"Kawit, Cavite\",\"permanent_address\":\"Blk 9 Lot 1, Brgy. Binakayan, Kawit, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"168\",\"weight_kg\":\"60\",\"father_name\":\"Roberto Manalo\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Perez Manalo\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Perez Manalo\",\"emergency_contact_no\":\"09182000017\",\"emergency_contact_address\":\"Blk 9 Lot 1, Brgy. Binakayan, Kawit, Cavite\",\"elementary_school\":\"Dasmarinas Elementary School 1\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Dasmarinas Integrated High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Dasmarinas Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"GAS\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"2nd Place Regional Coding Challenge\",\"special_skills\":\"Graphic Design, Video Editing, Technical Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000017\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000017\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000017\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,437,'2026-12-09 11:29:24','2026-12-09 19:29:24','julianmanalo.bscs17@example.edu.ph',NULL,0),(52,'Aria','Sison','2007-02-04','ariasison.bscs18@example.edu.ph','2026-12-09 19:29:24','09171000018','CS-02',1,'{\"middle_name\":\"Tolentino\",\"sex\":\"Female\",\"place_of_birth\":\"Rosario, Cavite\",\"permanent_address\":\"No. 17 Marseilla St., Brgy. Bagbag 1, Rosario, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"163\",\"weight_kg\":\"53\",\"father_name\":\"Roberto Sison\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Tolentino Sison\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Tolentino Sison\",\"emergency_contact_no\":\"09182000018\",\"emergency_contact_address\":\"No. 17 Marseilla St., Brgy. Bagbag 1, Rosario, Cavite\",\"elementary_school\":\"Imus Pilot Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Imus National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"General Juan Castaneda Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With Highest Honors (Grade 12)\",\"award_2\":\"1st Place Division Math Olympiad\",\"special_skills\":\"Public Speaking, Leadership, Logical Analysis\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000018\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000018\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000018\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,438,'2026-12-09 11:29:24','2026-12-09 19:29:24','ariasison.bscs18@example.edu.ph',NULL,0),(53,'Elijah','Gonzales','2007-06-07','elijahgonzales.bscs19@example.edu.ph','2026-12-09 19:29:24','09171000019','CS-02',1,'{\"middle_name\":\"Lim\",\"sex\":\"Male\",\"place_of_birth\":\"Tanza, Cavite\",\"permanent_address\":\"Phase 2 Lot 30, Brgy. Daang Amaya 1, Tanza, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"173\",\"weight_kg\":\"67\",\"father_name\":\"Roberto Gonzales\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Lim Gonzales\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Lim Gonzales\",\"emergency_contact_no\":\"09182000019\",\"emergency_contact_address\":\"Phase 2 Lot 30, Brgy. Daang Amaya 1, Tanza, Cavite\",\"elementary_school\":\"Bacoor Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Bacoor National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Bacoor City Senior High School - Dulong Bayan\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"TVL\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"Best Capstone Research Paper\",\"special_skills\":\"Algorithm Design, Mathematics, Teamwork\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000019\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000019\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000019\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,439,'2026-12-09 11:29:24','2026-12-09 19:29:24','elijahgonzales.bscs19@example.edu.ph',NULL,0),(54,'Scarlett','Espiritu','2006-12-02','scarlettespiritu.bscs20@example.edu.ph','2026-12-09 19:29:24','09171000020','CS-02',1,'{\"middle_name\":\"Velasco\",\"sex\":\"Female\",\"place_of_birth\":\"Amadeo, Cavite\",\"permanent_address\":\"No. 10 Crisanto De Los Reyes Ave., Brgy. Poblacion 1, Amadeo\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"154\",\"weight_kg\":\"46\",\"father_name\":\"Roberto Espiritu\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Velasco Espiritu\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Velasco Espiritu\",\"emergency_contact_no\":\"09182000020\",\"emergency_contact_address\":\"No. 10 Crisanto De Los Reyes Ave., Brgy. Poblacion 1, Amadeo\",\"elementary_school\":\"Tagaytay Central School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Tagaytay City Science National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Tagaytay City Science National High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"Academic Excellence Awardee\",\"award_2\":\"Top 3 STEM Strand Graduate\",\"special_skills\":\"Database Design, Troubleshooting, Creative Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000020\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000020\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000020\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,440,'2026-12-09 11:29:24','2026-12-09 19:29:24','scarlettespiritu.bscs20@example.edu.ph',NULL,0),(55,'Caleb','Concepcion','2007-04-25','calebconcepcion.bscs21@example.edu.ph','2026-12-09 19:29:24','09171000021','CS-02',1,'{\"middle_name\":\"Magsaysay\",\"sex\":\"Male\",\"place_of_birth\":\"Alfonso, Cavite\",\"permanent_address\":\"Lot 8, Brgy. Luksuhin Ibaba, Alfonso, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"177\",\"weight_kg\":\"74\",\"father_name\":\"Roberto Concepcion\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Magsaysay Concepcion\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Magsaysay Concepcion\",\"emergency_contact_no\":\"09182000021\",\"emergency_contact_address\":\"Lot 8, Brgy. Luksuhin Ibaba, Alfonso, Cavite\",\"elementary_school\":\"Silang Central Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Silang National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Cavite State University Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With High Honors (Grade 12)\",\"award_2\":\"Best in Computer Programming 1\",\"special_skills\":\"Programming, Web Design, Problem Solving\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000021\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000021\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000021\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,441,'2026-12-09 11:29:24','2026-12-09 19:29:24','calebconcepcion.bscs21@example.edu.ph',NULL,0),(56,'Luna','Miranda','2007-08-19','lunamiranda.bscs22@example.edu.ph','2026-12-09 19:29:24','09171000022','CS-02',1,'{\"middle_name\":\"Corpuz\",\"sex\":\"Female\",\"place_of_birth\":\"Indang, Cavite\",\"permanent_address\":\"No. 62 San Gregorio St., Brgy. Poblacion 2, Indang, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"160\",\"weight_kg\":\"52\",\"father_name\":\"Roberto Miranda\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Corpuz Miranda\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Corpuz Miranda\",\"emergency_contact_no\":\"09182000022\",\"emergency_contact_address\":\"No. 62 San Gregorio St., Brgy. Poblacion 2, Indang, Cavite\",\"elementary_school\":\"Dasmarinas Elementary School 1\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Dasmarinas Integrated High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Dasmarinas Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"2nd Place Regional Coding Challenge\",\"special_skills\":\"Graphic Design, Video Editing, Technical Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000022\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000022\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000022\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,442,'2026-12-09 11:29:24','2026-12-09 19:29:24','lunamiranda.bscs22@example.edu.ph',NULL,0),(57,'Nathan','Marquez','2006-10-14','nathanmarquez.bscs23@example.edu.ph','2026-12-09 19:29:24','09171000023','CS-02',1,'{\"middle_name\":\"Cabrera\",\"sex\":\"Male\",\"place_of_birth\":\"Naic, Cavite\",\"permanent_address\":\"Blk 6 Lot 14, Brgy. Ibayo Silangan, Naic, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"171\",\"weight_kg\":\"65\",\"father_name\":\"Roberto Marquez\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Cabrera Marquez\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Cabrera Marquez\",\"emergency_contact_no\":\"09182000023\",\"emergency_contact_address\":\"Blk 6 Lot 14, Brgy. Ibayo Silangan, Naic, Cavite\",\"elementary_school\":\"Imus Pilot Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Imus National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"General Juan Castaneda Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"TVL\",\"award_1\":\"With Highest Honors (Grade 12)\",\"award_2\":\"1st Place Division Math Olympiad\",\"special_skills\":\"Public Speaking, Leadership, Logical Analysis\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000023\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000023\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000023\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,443,'2026-12-09 11:29:24','2026-12-09 19:29:24','nathanmarquez.bscs23@example.edu.ph',NULL,0),(58,'Layla','Bautista','2007-05-27','laylabautista.bscs24@example.edu.ph','2026-12-09 19:29:24','09171000024','CS-02',1,'{\"middle_name\":\"Padilla\",\"sex\":\"Female\",\"place_of_birth\":\"Mendez, Cavite\",\"permanent_address\":\"No. 19 Galicia 1, Mendez, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"158\",\"weight_kg\":\"49\",\"father_name\":\"Roberto Bautista\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Padilla Bautista\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Padilla Bautista\",\"emergency_contact_no\":\"09182000024\",\"emergency_contact_address\":\"No. 19 Galicia 1, Mendez, Cavite\",\"elementary_school\":\"Bacoor Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Bacoor National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Bacoor City Senior High School - Dulong Bayan\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"ABM\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"Best Capstone Research Paper\",\"special_skills\":\"Algorithm Design, Mathematics, Teamwork\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000024\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000024\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000024\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,444,'2026-12-09 11:29:24','2026-12-09 19:29:24','laylabautista.bscs24@example.edu.ph',NULL,0),(59,'Adrian','Villamor','2007-01-31','adrianvillamor.bscs25@example.edu.ph','2026-12-09 19:29:24','09171000025','CS-02',1,'{\"middle_name\":\"Roldan\",\"sex\":\"Male\",\"place_of_birth\":\"Silang, Cavite\",\"permanent_address\":\"Blk 3 Lot 7, Brgy. Lalaan 2, Silang, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"175\",\"weight_kg\":\"69\",\"father_name\":\"Roberto Villamor\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Roldan Villamor\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Roldan Villamor\",\"emergency_contact_no\":\"09182000025\",\"emergency_contact_address\":\"Blk 3 Lot 7, Brgy. Lalaan 2, Silang, Cavite\",\"elementary_school\":\"Tagaytay Central School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Tagaytay City Science National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Tagaytay City Science National High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"Academic Excellence Awardee\",\"award_2\":\"Top 3 STEM Strand Graduate\",\"special_skills\":\"Database Design, Troubleshooting, Creative Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000025\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000025\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000025\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,445,'2026-12-09 11:29:24','2026-12-09 19:29:24','adrianvillamor.bscs25@example.edu.ph',NULL,0),(60,'Penelope','Enriquez','2006-09-06','penelopeenriquez.bscs26@example.edu.ph','2026-12-09 19:29:25','09171000026','CS-02',1,'{\"middle_name\":\"Galvez\",\"sex\":\"Female\",\"place_of_birth\":\"Dasmarinas, Cavite\",\"permanent_address\":\"Phase 4 Lot 11, Brgy. Paliparan 3, Dasmarinas, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"161\",\"weight_kg\":\"51\",\"father_name\":\"Roberto Enriquez\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Galvez Enriquez\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Galvez Enriquez\",\"emergency_contact_no\":\"09182000026\",\"emergency_contact_address\":\"Phase 4 Lot 11, Brgy. Paliparan 3, Dasmarinas, Cavite\",\"elementary_school\":\"Silang Central Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Silang National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Cavite State University Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With High Honors (Grade 12)\",\"award_2\":\"Best in Computer Programming 1\",\"special_skills\":\"Programming, Web Design, Problem Solving\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000026\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000026\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000026\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,446,'2026-12-09 11:29:25','2026-12-09 19:29:25','penelopeenriquez.bscs26@example.edu.ph',NULL,0),(61,'Christian','Zamora','2007-07-23','christianzamora.bscs27@example.edu.ph','2026-12-09 19:29:25','09171000027','CS-02',1,'{\"middle_name\":\"Legaspi\",\"sex\":\"Male\",\"place_of_birth\":\"Imus, Cavite\",\"permanent_address\":\"No. 54 Anabu 2-B, Imus, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"179\",\"weight_kg\":\"75\",\"father_name\":\"Roberto Zamora\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Legaspi Zamora\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Legaspi Zamora\",\"emergency_contact_no\":\"09182000027\",\"emergency_contact_address\":\"No. 54 Anabu 2-B, Imus, Cavite\",\"elementary_school\":\"Dasmarinas Elementary School 1\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Dasmarinas Integrated High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Dasmarinas Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"2nd Place Regional Coding Challenge\",\"special_skills\":\"Graphic Design, Video Editing, Technical Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000027\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000027\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000027\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,447,'2026-12-09 11:29:25','2026-12-09 19:29:25','christianzamora.bscs27@example.edu.ph',NULL,0),(62,'Nora','Evangelista','2007-03-08','noraevangelista.bscs28@example.edu.ph','2026-12-09 19:29:25','09171000028','CS-02',1,'{\"middle_name\":\"Macaraeg\",\"sex\":\"Female\",\"place_of_birth\":\"Bacoor, Cavite\",\"permanent_address\":\"Blk 8 Lot 5, Brgy. Mambog 4, Bacoor, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"156\",\"weight_kg\":\"48\",\"father_name\":\"Roberto Evangelista\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Macaraeg Evangelista\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Macaraeg Evangelista\",\"emergency_contact_no\":\"09182000028\",\"emergency_contact_address\":\"Blk 8 Lot 5, Brgy. Mambog 4, Bacoor, Cavite\",\"elementary_school\":\"Imus Pilot Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Imus National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"General Juan Castaneda Senior High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"TVL\",\"award_1\":\"With Highest Honors (Grade 12)\",\"award_2\":\"1st Place Division Math Olympiad\",\"special_skills\":\"Public Speaking, Leadership, Logical Analysis\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000028\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000028\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000028\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,448,'2026-12-09 11:29:25','2026-12-09 19:29:25','noraevangelista.bscs28@example.edu.ph',NULL,0),(63,'Owen','Francisco','2006-11-24','owenfrancisco.bscs29@example.edu.ph','2026-12-09 19:29:25','09171000029','CS-02',1,'{\"middle_name\":\"Arellano\",\"sex\":\"Male\",\"place_of_birth\":\"General Trias, Cavite\",\"permanent_address\":\"Lot 21, Brgy. San Francisco, General Trias, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"170\",\"weight_kg\":\"64\",\"father_name\":\"Roberto Francisco\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Arellano Francisco\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Arellano Francisco\",\"emergency_contact_no\":\"09182000029\",\"emergency_contact_address\":\"Lot 21, Brgy. San Francisco, General Trias, Cavite\",\"elementary_school\":\"Bacoor Elementary School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Bacoor National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Bacoor City Senior High School - Dulong Bayan\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"With Honors (Grade 12)\",\"award_2\":\"Best Capstone Research Paper\",\"special_skills\":\"Algorithm Design, Mathematics, Teamwork\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000029\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000029\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000029\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,449,'2026-12-09 11:29:25','2026-12-09 19:29:25','owenfrancisco.bscs29@example.edu.ph',NULL,0),(64,'Audrey','Delos Santos','2007-04-02','audreydelossantos.bscs30@example.edu.ph','2026-12-09 19:29:25','09171000030','CS-02',1,'{\"middle_name\":\"Ilagan\",\"sex\":\"Female\",\"place_of_birth\":\"Tagaytay, Cavite\",\"permanent_address\":\"No. 27 Mendez Crossing West, Tagaytay, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Roman Catholic\",\"height_cm\":\"162\",\"weight_kg\":\"53\",\"father_name\":\"Roberto Delos Santos\",\"father_occupation\":\"Engineer\",\"mother_name\":\"Elena Ilagan Delos Santos\",\"mother_occupation\":\"Teacher\",\"language_dialect\":\"Filipino, English\",\"emergency_contact_person\":\"Elena Ilagan Delos Santos\",\"emergency_contact_no\":\"09182000030\",\"emergency_contact_address\":\"No. 27 Mendez Crossing West, Tagaytay, Cavite\",\"elementary_school\":\"Tagaytay Central School\",\"elementary_year_graduated\":\"2019\",\"junior_high_school\":\"Tagaytay City Science National High School\",\"junior_high_school_year_graduated\":\"2023\",\"senior_high_school\":\"Tagaytay City Science National High School\",\"senior_high_school_year_graduated\":\"2025\",\"shs_strand\":\"STEM\",\"award_1\":\"Academic Excellence Awardee\",\"award_2\":\"Top 3 STEM Strand Graduate\",\"special_skills\":\"Database Design, Troubleshooting, Creative Writing\",\"reference_1_name\":\"Prof. Arturo Ramirez\",\"reference_1_contact\":\"09193000030\",\"reference_2_name\":\"Ms. Clarissa Bautista\",\"reference_2_contact\":\"09204000030\",\"reference_3_name\":\"Mr. Danilo Morales\",\"reference_3_contact\":\"09215000030\",\"second_program_id\":\"IT-03\"}','approved',NULL,2,450,'2026-12-09 11:29:25','2026-12-09 19:29:25','audreydelossantos.bscs30@example.edu.ph',NULL,0);
/*!40000 ALTER TABLE `student_applications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `student_course_results`
--

DROP TABLE IF EXISTS `student_course_results`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `student_course_results` (
  `result_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `student_user_id` bigint(20) unsigned NOT NULL,
  `course_id` int(10) unsigned NOT NULL,
  `term_id` bigint(20) unsigned NOT NULL,
  `result_status` enum('passed','failed','incomplete','dropped') NOT NULL,
  `recorded_by_user_id` bigint(20) unsigned NOT NULL,
  `recorded_at` datetime NOT NULL DEFAULT current_timestamp(),
  `final_grade` enum('1.00','1.25','1.50','2.00','2.50','3.00','5.00','INC','D','1.75','2.75') DEFAULT NULL,
  PRIMARY KEY (`result_id`),
  UNIQUE KEY `uq_atlas_result` (`student_user_id`,`course_id`,`term_id`),
  KEY `course_id` (`course_id`),
  KEY `term_id` (`term_id`),
  KEY `recorded_by_user_id` (`recorded_by_user_id`),
  CONSTRAINT `student_course_results_ibfk_1` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `student_course_results_ibfk_2` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `student_course_results_ibfk_3` FOREIGN KEY (`term_id`) REFERENCES `academic_terms` (`term_id`),
  CONSTRAINT `student_course_results_ibfk_4` FOREIGN KEY (`recorded_by_user_id`) REFERENCES `users` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=1180 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `student_course_results`
--

LOCK TABLES `student_course_results` WRITE;
/*!40000 ALTER TABLE `student_course_results` DISABLE KEYS */;
/*!40000 ALTER TABLE `student_course_results` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `student_notifications`
--

DROP TABLE IF EXISTS `student_notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `student_notifications` (
  `notification_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `event_key` varchar(100) NOT NULL,
  `title` varchar(160) NOT NULL,
  `message` varchar(500) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `seen_at` datetime DEFAULT NULL,
  PRIMARY KEY (`notification_id`),
  UNIQUE KEY `uq_notification_event` (`event_key`),
  KEY `ix_notification_owner` (`user_id`,`notification_id`),
  CONSTRAINT `fk_notification_student` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `student_notifications`
--

LOCK TABLES `student_notifications` WRITE;
/*!40000 ALTER TABLE `student_notifications` DISABLE KEYS */;
INSERT INTO `student_notifications` VALUES (9,379,'application_approved:31','Application approved','Your application has been approved. You can now access your student profile.','2026-12-09 18:09:44','2026-12-09 20:53:23');
/*!40000 ALTER TABLE `student_notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `student_number_sequences`
--

DROP TABLE IF EXISTS `student_number_sequences`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `student_number_sequences` (
  `school_year` char(4) NOT NULL,
  `last_number` int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`school_year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `student_number_sequences`
--

LOCK TABLES `student_number_sequences` WRITE;
/*!40000 ALTER TABLE `student_number_sequences` DISABLE KEYS */;
INSERT INTO `student_number_sequences` VALUES ('2026',43);
/*!40000 ALTER TABLE `student_number_sequences` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `student_sections`
--

DROP TABLE IF EXISTS `student_sections`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `student_sections` (
  `student_user_id` bigint(20) unsigned NOT NULL,
  `section_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`student_user_id`),
  KEY `section_id` (`section_id`),
  CONSTRAINT `student_sections_ibfk_1` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `student_sections_ibfk_2` FOREIGN KEY (`section_id`) REFERENCES `sections` (`section_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `student_sections`
--

LOCK TABLES `student_sections` WRITE;
/*!40000 ALTER TABLE `student_sections` DISABLE KEYS */;
INSERT INTO `student_sections` VALUES (379,399);
/*!40000 ALTER TABLE `student_sections` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `users` (
  `user_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `full_name` varchar(160) NOT NULL,
  `email` varchar(254) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('student','registrar','admin') NOT NULL,
  `account_status` enum('active','suspended') NOT NULL DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `student_number` char(9) DEFAULT NULL,
  `program_id` varchar(10) DEFAULT NULL,
  `year_level` tinyint(3) unsigned DEFAULT NULL,
  `must_change_password` tinyint(1) NOT NULL DEFAULT 0,
  `password_version` int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_student_number` (`student_number`)
) ENGINE=InnoDB AUTO_INCREMENT=452 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'Alex Rivera','student@edutrack.edu','$2y$10$kf49LVB4WILhhNDmHURj3uyNDC8yS0xqMcJC5swc7.bhzqJ0VCnx2','student','active','2026-12-04 11:21:53',NULL,NULL,NULL,0,1),(2,'Jordan Santos','registrar@edutrack.edu','$2y$10$PF1oGJsfiE9Fl4FcCjIQNOBpv5AxqQD9Q2Jl5YJ14pp2pCqWeekqK','registrar','active','2026-12-04 11:21:53',NULL,NULL,NULL,0,1),(3,'Casey Reyes','admin@edutrack.edu','$2y$10$g2tTy4ZuXYbWCFa9T12HCuae1Ck4ZFsqBOjmreZ0/WgRlorOXARzu','admin','active','2026-12-04 11:21:53',NULL,NULL,NULL,0,1),(379,'Jefferson Michael Riosa Tan','jemrtan@edutrack.edu','$2y$10$H9REkssOA2uykwdIDo85hu18mDVLeFu3OxLColc9PQYMa7aw4LUSC','student','active','2026-12-09 10:02:33','202600013','CS-02',1,0,0),(421,'Mateo Cruz Reyes','mcreyes@edutrack.edu','$2y$10$6Wa61wLpauTN2wIzOGDucOSA70ra4Nm/fV7upHbkvtAOGoXwrdXW2','student','active','2026-12-09 11:29:23','202600014','CS-02',1,0,0),(422,'Sofia Santos Mendoza','ssmendoza@edutrack.edu','$2y$10$mCguUnBsUOksWX7n0H/xIOSZx4GnUPy7XdMd.FhlfwSa7WJt.3Oeq','student','active','2026-12-09 11:29:23','202600015','CS-02',1,0,0),(423,'Gabriel Dela Cruz Bautista','gdbautista@edutrack.edu','$2y$10$rCVOGQzmOrsjtt4AFBahtu6vIX8pmjBA21cmXsAiSbrmfti4aUKUe','student','active','2026-12-09 11:29:23','202600016','CS-02',1,0,0),(424,'Isabella Garcia Villanueva','igvillanueva@edutrack.edu','$2y$10$vuQgUcolGYHeoCgKbvH9P.PQ8J5Q4EOnXvRZt35BLjfe8Kp5p7mXq','student','active','2026-12-09 11:29:23','202600017','CS-02',1,0,0),(425,'Lucas Ramos Aquino','lraquino@edutrack.edu','$2y$10$fZIeKeygc9o/QBWFIH4MpeKiCdlNm5Dq6xZAvo2QRDjldgyfabLn2','student','active','2026-12-09 11:29:23','202600018','CS-02',1,0,0),(426,'Chloe Torres Castillo','ctcastillo@edutrack.edu','$2y$10$cyeFO8e1ZiGt8E54jRsj/e4k.QKMGSIHtAoOktRiav0bvmMMSWYFG','student','active','2026-12-09 11:29:23','202600019','CS-02',1,0,0),(427,'Liam Navarro Ocampo','lnocampo@edutrack.edu','$2y$10$.IXWxzcjDJsf2xOzhRDkfO4oyxD.LIlY1fo8IBgAvI0m86Gz.wpdK','student','active','2026-12-09 11:29:23','202600020','CS-02',1,0,0),(428,'Hannah Flores Soriano','hfsoriano@edutrack.edu','$2y$10$kWGSajlFXnV2y3oDIVQkhulA2ALuxo3DhPYaECxQvSItC4WGKO16K','student','active','2026-12-09 11:29:23','202600021','CS-02',1,0,0),(429,'Ethan Morales De Leon','emdeleon@edutrack.edu','$2y$10$WgwKxUKshylKJZW6zPwRMO4x.tL1.4lhE3Gp.mEczr0YJ4Hi0v0Xi','student','active','2026-12-09 11:29:24','202600022','CS-02',1,0,0),(430,'Mia Valdez Salazar','mvsalazar@edutrack.edu','$2y$10$Z1UFkIDdNMwAYOFMyyZZIOqgwzEgYOti9XmUX9MmrJFFN2bHQ2fWu','student','active','2026-12-09 11:29:24','202600023','CS-02',1,0,0),(431,'Noah Pascual Mercado','npmercado@edutrack.edu','$2y$10$XYjvAou1VxQD4WTLFujon.6QeljU.tlLLCqmOqFWAacUnKKb6uMYu','student','active','2026-12-09 11:29:24','202600024','CS-02',1,0,0),(432,'Zoe Domingo Fernandez','zdfernandez@edutrack.edu','$2y$10$1j7XKP0sQtP.8w4GihdG6.7sErkfWQj9bqXai6IM9fhhH1VChi04y','student','active','2026-12-09 11:29:24','202600025','CS-02',1,0,0),(433,'Daniel Rivera Gutierrez','drgutierrez@edutrack.edu','$2y$10$st/tM0HeDritGRDc8EigzO.RRybIW00PzVG6FKIqdnm9VacgjufB6','student','active','2026-12-09 11:29:24','202600026','CS-02',1,0,0),(434,'Avery Castro Dizon','acdizon@edutrack.edu','$2y$10$qX8MiVagvetUgZS.Va87tenb63hQLtsWhRdNrTN2UBg9dmRETy95u','student','active','2026-12-09 11:29:24','202600027','CS-02',1,0,0),(435,'Sebastian Alvarez Pineda','sapineda@edutrack.edu','$2y$10$EteqySJbXPxh2qPxNZskE.YdU/Vw27Qa8FAMNTdAzBm6jHi9RSQdG','student','active','2026-12-09 11:29:24','202600028','CS-02',1,0,0),(436,'Camila Santiago Aguilar','csaguilar@edutrack.edu','$2y$10$zP.6EnfprSkpuWgJD21IHOK5qz1K6XVlu3HFd9iPwQqg9QCQI4H0O','student','active','2026-12-09 11:29:24','202600029','CS-02',1,0,0),(437,'Julian Perez Manalo','jpmanalo@edutrack.edu','$2y$10$pS7dRq9R1mAwijEBKXz4n.BYRTcu.FoSkpQFhRApYhy6wyFufuN26','student','active','2026-12-09 11:29:24','202600030','CS-02',1,0,0),(438,'Aria Tolentino Sison','atsison@edutrack.edu','$2y$10$SeEYUyN6F7wxYYEPkY5MI./8gv.o2lwKDRCCPffgZZrxZ.ZT4NLjO','student','active','2026-12-09 11:29:24','202600031','CS-02',1,0,0),(439,'Elijah Lim Gonzales','elgonzales@edutrack.edu','$2y$10$UBxtxHPKc.3nk.mCpaELCuVgXjSEYoSTCDAW8wxhMVem8SdNHVtVm','student','active','2026-12-09 11:29:24','202600032','CS-02',1,0,0),(440,'Scarlett Velasco Espiritu','svespiritu@edutrack.edu','$2y$10$mWKc/ATfpBwK7TLQo9v.KeyIwREeX8tibJT.5r53GxkY0DptxgJVi','student','active','2026-12-09 11:29:24','202600033','CS-02',1,0,0),(441,'Caleb Magsaysay Concepcion','cmconcepcion@edutrack.edu','$2y$10$kdWHEg9eXzreOOiJ8s10Wuzjn/einWnZSgf2ZfIe9GhTJRv7jfwyW','student','active','2026-12-09 11:29:24','202600034','CS-02',1,0,0),(442,'Luna Corpuz Miranda','lcmiranda@edutrack.edu','$2y$10$B4B8NgExleUYYVI89rYN1uvXjxiNpJfVt4DLhy5GKe2pP9GIJKHI6','student','active','2026-12-09 11:29:24','202600035','CS-02',1,0,0),(443,'Nathan Cabrera Marquez','ncmarquez@edutrack.edu','$2y$10$Wb.xMRx1/dWuvANmxoEWI.QmCXxosejAUmXdlMD.RQXEYgE7X/Ss6','student','active','2026-12-09 11:29:24','202600036','CS-02',1,0,0),(444,'Layla Padilla Bautista','lpbautista@edutrack.edu','$2y$10$OI5troTuSy.Q6gOWkc5Pqe4khkORJPeTdrUmwRzqDwaTifMn7/9va','student','active','2026-12-09 11:29:24','202600037','CS-02',1,0,0),(445,'Adrian Roldan Villamor','arvillamor@edutrack.edu','$2y$10$ZY1hg24ZGoAVlGh5F5vtzO6/7y.C.VZpKbtt7Xzq50oKQ2O6j0oMS','student','active','2026-12-09 11:29:24','202600038','CS-02',1,0,0),(446,'Penelope Galvez Enriquez','pgenriquez@edutrack.edu','$2y$10$UNmDrnOO7ncI32zE/WP2weZC30pn91ZbzYAPCQs7zVVX43PxplXFS','student','active','2026-12-09 11:29:25','202600039','CS-02',1,0,0),(447,'Christian Legaspi Zamora','clzamora@edutrack.edu','$2y$10$tVy3dSNKPQlhUxx1XLf4cOhml4AaKq0j8WRXTLYOi/Yiu0ok2Xgpy','student','active','2026-12-09 11:29:25','202600040','CS-02',1,0,0),(448,'Nora Macaraeg Evangelista','nmevangelista@edutrack.edu','$2y$10$jQ0PxrdMg7UAeNStD24RSegc4ZlAAmg1ijwa5MM7eZnD.L4Qk/ubS','student','active','2026-12-09 11:29:25','202600041','CS-02',1,0,0),(449,'Owen Arellano Francisco','oafrancisco@edutrack.edu','$2y$10$5v23tmn5a/0vUqiEtSHiiO4ep6JrjRsyyL0drjfTr67uamcmAWs0y','student','active','2026-12-09 11:29:25','202600042','CS-02',1,0,0),(450,'Audrey Ilagan Delos Santos','aidelossantos@edutrack.edu','$2y$10$BbogWcA6JcQEnu7XANi7YejuNDAH2Yx93ReO7TMLqA0tt0jJjYDhi','student','active','2026-12-09 11:29:25','202600043','CS-02',1,0,0);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'edutrack_db'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed
