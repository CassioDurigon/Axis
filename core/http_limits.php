<?php
// Shared by calendar's single and parallel cURL requests. No response bodies are logged.
function axisBoundCurl($handle, ?string &$body): void {
    curl_setopt_array($handle, axisCurlOptions($body));
}
function axisCurlOptions(?string &$body): array {
    $body = '';
    return [
        CURLOPT_CONNECTTIMEOUT=>5, CURLOPT_TIMEOUT=>10,
        CURLOPT_FOLLOWLOCATION=>false, CURLOPT_SSL_VERIFYPEER=>true, CURLOPT_SSL_VERIFYHOST=>2,
        CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,
        CURLOPT_WRITEFUNCTION=>static function ($ch, string $chunk) use (&$body): int {
            if (strlen($body)+strlen($chunk) > 2097152) return 0;
            $body .= $chunk;
            return strlen($chunk);
        }
    ];
}
function axisRemoteJson($handle, string $body): array {
    if (curl_getinfo($handle,CURLINFO_HTTP_CODE) === 401) axisFail(401,'GOOGLE_REAUTH_REQUIRED');
    if (curl_errno($handle) !== 0 || curl_getinfo($handle,CURLINFO_HTTP_CODE) !== 200) throw new RuntimeException('Calendar transport failed');
    $value = json_decode($body,true,32,JSON_THROW_ON_ERROR);
    if (!is_array($value)) throw new RuntimeException('Calendar payload invalid');
    return $value;
}
