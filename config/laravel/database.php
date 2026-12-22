<?php

return [
    'default' => 'mysql',
    'connections' => [
        'mysql' => [
            'driver' => 'mysql',
            'host' => env('DB_HOST', '127.0.0.1'),
            'port' => env('DB_PORT', '3306'),
            'database' => env('DB_NAME', env('DB_DATABASE', 'axis')),
            'username' => env('DB_USER', env('DB_USERNAME', 'axis')),
            'password' => env('DB_PASS', env('DB_PASSWORD', '')),
            'charset' => 'utf8mb4',
            'collation' => 'utf8mb4_0900_ai_ci',
            'timezone' => '-03:00',
            'strict' => true,
            'prefix' => '',
            'options' => [
                PDO::ATTR_TIMEOUT => 5,
                PDO::MYSQL_ATTR_INIT_COMMAND => 'SET SESSION innodb_lock_wait_timeout = 5',
            ],
        ],
    ],
];
