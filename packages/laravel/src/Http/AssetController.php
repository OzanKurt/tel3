<?php

namespace OzanKurt\Tel3\Http;

use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** Serves the bundled tel3 assets from this package, so pages need no CDN. */
class AssetController
{
    private const TYPES = [
        'js' => 'application/javascript; charset=utf-8',
        'css' => 'text/css; charset=utf-8',
        'svg' => 'image/svg+xml',
    ];

    public function __invoke(string $path): BinaryFileResponse
    {
        $base = realpath(__DIR__.'/../../resources/dist');
        $file = realpath($base.DIRECTORY_SEPARATOR.$path);
        $ext = pathinfo((string) $file, PATHINFO_EXTENSION);

        // realpath + prefix check rejects ../ traversal and anything outside the asset folder.
        if ($base === false || $file === false || ! str_starts_with($file, $base.DIRECTORY_SEPARATOR) || ! isset(self::TYPES[$ext]) || ! is_file($file)) {
            throw new NotFoundHttpException();
        }

        return (new BinaryFileResponse($file, 200, ['Content-Type' => self::TYPES[$ext]]))
            ->setPublic()
            ->setMaxAge(31536000)
            ->setAutoEtag();
    }
}
