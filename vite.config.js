import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';

export default defineConfig({
    plugins: [
        laravel({
            input: [
                'resources/css/app.css',
                'resources/css/auth.css',
                'resources/js/theme.js',
                'resources/js/app.js',
                'resources/js/perfil.js',
                'resources/js/onboarding.js',
                'resources/js/feedback.js',
                'resources/js/login.js',
            ],
            refresh: true,
        }),
    ],
});
