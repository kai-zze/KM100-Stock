<?php

use Valet\Drivers\BasicValetDriver;

/**
 * Serve the built Vite SPA (dist/) through Herd.
 *
 * This project has a `public/` directory, so Herd's default driver points the
 * web root at `public/` and looks for an index.php / index.html there. The
 * compiled app lives in `dist/`, so this driver redirects the web root to it.
 */
class LocalValetDriver extends BasicValetDriver
{
    public function serves(string $sitePath, string $siteName, string $uri): bool
    {
        return is_dir($sitePath.'/dist');
    }

    public function isStaticFile(string $sitePath, string $siteName, string $uri)
    {
        $dist = $sitePath.'/dist';

        if (file_exists($staticFilePath = $dist.rtrim($uri, '/').'/index.html')) {
            return $staticFilePath;
        } elseif ($this->isActualFile($staticFilePath = $dist.$uri)) {
            return $staticFilePath;
        }

        return false;
    }

    public function frontControllerPath(string $sitePath, string $siteName, string $uri): ?string
    {
        $docRoot = $sitePath.'/dist';

        $_SERVER['PHP_SELF'] = $uri;
        $_SERVER['SERVER_ADDR'] = $_SERVER['SERVER_ADDR'] ?? '127.0.0.1';
        $_SERVER['SERVER_NAME'] = $_SERVER['HTTP_HOST'];

        $uri = rtrim($uri, '/');

        $candidates = [
            $docRoot.$uri,
            $docRoot.$uri.'/index.html',
            $docRoot.'/index.html',
        ];

        foreach ($candidates as $candidate) {
            if ($this->isActualFile($candidate)) {
                $_SERVER['SCRIPT_FILENAME'] = $candidate;
                $_SERVER['SCRIPT_NAME'] = str_replace($docRoot, '', $candidate);
                $_SERVER['DOCUMENT_ROOT'] = $docRoot;

                return $candidate;
            }
        }

        return null;
    }
}
