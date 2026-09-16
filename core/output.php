<?php
// Validação de URL na saída, sem transformar o valor persistido.
function axisHttpUrl($value): ?string
{
    if (!is_string($value) || preg_match('/[\x00-\x20\x7f\\\\]/', $value) || !preg_match('~^https?://~i', $value)) return null;
    $parts = parse_url($value);
    if (!$parts || empty($parts['host']) || !in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)) return null;
    return $value;
}

function axisHexColor($value): bool
{
    return is_string($value) && preg_match('/\A#(?:[a-f0-9]{3}|[a-f0-9]{6})\z/i', $value) === 1;
}
