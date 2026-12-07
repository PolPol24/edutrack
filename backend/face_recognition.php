<?php
declare(strict_types=1);

interface FaceRecognitionProvider
{
    /** @param list<array{bytes: string, mime: string}> $images */
    public function enroll(string $subject, array $images): void;

    public function remove(string $subject): void;

    /**
     * @param array{bytes: string, mime: string} $image
     * @param list<string> $eligibleSubjects
     * @return list<array{subject: string, similarity: float}>
     */
    public function recognize(array $image, array $eligibleSubjects): array;

    public function modelLabel(): string;
}

final class FaceRecognitionQualityException extends RuntimeException {}
final class FaceRecognitionUnavailableException extends RuntimeException {}

final class CompreFaceHttpException extends RuntimeException
{
    public function __construct(public readonly int $status)
    {
        parent::__construct('The CompreFace request failed (HTTP ' . $status . ').');
    }
}

final class CompreFaceRecognition implements FaceRecognitionProvider
{
    public function __construct(private readonly array $config) {}

    public function enroll(string $subject, array $images): void
    {
        $path = '/faces?' . http_build_query(['subject' => $subject, 'det_prob_threshold' => '0.8']);
        $accepted = 0;
        try {
            foreach ($images as $image) {
                try {
                    $this->request('POST', $path, $image);
                    $accepted++;
                } catch (CompreFaceHttpException $error) {
                    if ($error->status !== 400) {
                        throw $error;
                    }
                }
            }
            if ($accepted < 3) {
                throw new FaceRecognitionQualityException('A face was detected in fewer than three captured images. Retake the images with your face centered, eyes open, and good lighting.');
            }
        } catch (Throwable $error) {
            try {
                $this->remove($subject);
            } catch (Throwable $cleanupError) {
                error_log('Unable to clean up incomplete face enrollment: ' . $cleanupError->getMessage());
            }
            throw $error;
        }
    }

    public function remove(string $subject): void
    {
        $this->request('DELETE', '/subjects/' . rawurlencode($subject));
    }

    public function recognize(array $image, array $eligibleSubjects): array
    {
        if (!$eligibleSubjects) {
            return [];
        }
        $eligible = array_fill_keys($eligibleSubjects, true);
        $payload = $this->request('POST', '/recognize?limit=0&prediction_count=5&det_prob_threshold=0.8', $image);
        $faces = $payload['result'] ?? [];
        if (!is_array($faces)) {
            return [];
        }
        $matches = [];
        foreach ($faces as $face) {
            $subjects = $face['subjects'] ?? [];
            if (!is_array($subjects)) {
                continue;
            }
            foreach ($subjects as $match) {
                $subject = $match['subject'] ?? null;
                $score = filter_var($match['similarity'] ?? null, FILTER_VALIDATE_FLOAT);
                if (is_string($subject) && isset($eligible[$subject]) && $score !== false && $score >= 0 && $score <= 1) {
                    $matches[] = ['subject' => $subject, 'similarity' => (float)$score];
                }
            }
        }
        return $matches;
    }

    public function modelLabel(): string
    {
        return 'CompreFace local';
    }

    private function request(string $method, string $path, ?array $image = null): array
    {
        $url = trim((string)($this->config['compreface_url'] ?? ''));
        $apiKey = trim((string)($this->config['compreface_api_key'] ?? ''));
        $parts = parse_url($url);
        if (!$parts || !in_array(strtolower((string)($parts['scheme'] ?? '')), ['http', 'https'], true)
            || !in_array(strtolower((string)($parts['host'] ?? '')), ['localhost', '127.0.0.1', '[::1]'], true)
            || isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment'])
            || $apiKey === '' || str_contains($apiKey, 'replace-with')) {
            throw new FaceRecognitionUnavailableException('Configure the local CompreFace URL and service API key.');
        }
        if (!extension_loaded('curl')) {
            throw new FaceRecognitionUnavailableException('Enable the PHP cURL extension to connect to CompreFace.');
        }

        $curl = curl_init(rtrim($url, '/') . '/api/v1/recognition' . $path);
        if ($curl === false) {
            throw new FaceRecognitionUnavailableException('Unable to initialize the CompreFace request.');
        }
        curl_setopt_array($curl, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => ['x-api-key: ' . $apiKey, 'Accept: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 60,
        ]);
        if ($image !== null) {
            curl_setopt($curl, CURLOPT_POSTFIELDS, ['file' => new CURLStringFile($image['bytes'], 'face.jpg', $image['mime'])]);
        }

        $response = curl_exec($curl);
        $status = (int)curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        if (!is_string($response)) {
            throw new FaceRecognitionUnavailableException('CompreFace could not be reached: ' . curl_error($curl));
        }
        if ($method === 'DELETE' && ($status === 404 || ($status >= 200 && $status < 300))) {
            return [];
        }
        if ($status >= 500) {
            throw new FaceRecognitionUnavailableException('CompreFace returned HTTP ' . $status . '.');
        }
        $payload = json_decode($response, true);
        if ($status < 200 || $status >= 300 || !is_array($payload)) {
            throw new CompreFaceHttpException($status);
        }
        return $payload;
    }
}

function face_recognition_provider(): FaceRecognitionProvider
{
    global $localConfig;
    static $provider = null;
    return $provider ??= new CompreFaceRecognition($localConfig);
}
