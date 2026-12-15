<?php

namespace OzanKurt\Tel3\Http;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** Serves the bundled tel3 assets from this package, so pages need no CDN. */
class AssetController
{
    private const TYPES = [
        'js' => 'application/javascript; charset=utf-8',
        'css' => 'text/css; charset=utf-8',
        'svg' => 'image/svg+xml',
    ];

    public function __invoke(Request $request, string $path): Response
    {
        $base = realpath(__DIR__.'/../../resources/dist');
        $file = str_contains($path, "\0") ? false : realpath($base.DIRECTORY_SEPARATOR.$path);
        $ext = pathinfo((string) $file, PATHINFO_EXTENSION);

        // realpath + prefix check rejects ../ traversal and anything outside the asset folder.
        if ($base === false || $file === false || ! str_starts_with($file, $base.DIRECTORY_SEPARATOR) || ! isset(self::TYPES[$ext]) || ! is_file($file)) {
            throw new NotFoundHttpException();
        }

        $response = (new BinaryFileResponse($file, 200, [
            'Content-Type' => self::TYPES[$ext],
            'X-Content-Type-Options' => 'nosniff',
        ]))
            ->setPublic()
            // Versioned URLs (?v=, from @tel3Scripts) never change; others (lazy chunks, flags) revalidate daily.
            ->setMaxAge($request->query->has('v') ? 31536000 : 86400)
            ->setAutoEtag()
            ->setAutoLastModified();
        $response->isNotModified($request);

        return $response;
    }
}
