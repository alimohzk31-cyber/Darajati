/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-43e44e5a'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "901fe8a0a133ce1683b3206453103e8d"
  }, {
    "url": "pwa-512x512.png",
    "revision": "569a3b85411a38442a8d597c3cfa5f5e"
  }, {
    "url": "pwa-192x192.png",
    "revision": "80a5a9f3d556432fbac290dcf2ccf564"
  }, {
    "url": "index.html",
    "revision": "5dc8c8ca9e8ca74e3e0d69827fb7a07b"
  }, {
    "url": "icon.svg",
    "revision": "ad1885eab16fc80e3505961293171175"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "683f2b259a05abdd18b0859b0cc1e611"
  }, {
    "url": "404.html",
    "revision": "5dc8c8ca9e8ca74e3e0d69827fb7a07b"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/index-Db82SZHI.js",
    "revision": null
  }, {
    "url": "assets/index-6xnjE1gN.css",
    "revision": null
  }, {
    "url": "assets/aistudio/file_00000000ac7082108c76e7148ac6b563_b4887a87.png",
    "revision": null
  }, {
    "url": "assets/aistudio/file_00000000491882108d7cdaffd914246b_73483b23.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "683f2b259a05abdd18b0859b0cc1e611"
  }, {
    "url": "icon.svg",
    "revision": "ad1885eab16fc80e3505961293171175"
  }, {
    "url": "pwa-192x192.png",
    "revision": "80a5a9f3d556432fbac290dcf2ccf564"
  }, {
    "url": "pwa-512x512.png",
    "revision": "569a3b85411a38442a8d597c3cfa5f5e"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "901fe8a0a133ce1683b3206453103e8d"
  }, {
    "url": "manifest.webmanifest",
    "revision": "3df8276b79f04d06a260baad4f1abc1f"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/Darajati/index.html"), {
    denylist: [/^\/admin/i, /^\/api/i, /^\/uploads/i, /^\/Darajati\/(admin|api|uploads)(\/|$)/i]
  }));
  workbox.registerRoute(/\/(admin|api\/admin)(\/|$)/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/AdminDashboard/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/\/api\/health$/i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/\/api\//i, new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(/^\/uploads\/images\//i, new workbox.CacheFirst({
    "cacheName": "darajati-public-images",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 250,
      maxAgeSeconds: 2592000
    }), new workbox.CacheableResponsePlugin({
      statuses: [200],
      headers: {
        'X-Darajati-Media-Scope': 'public'
      }
    })]
  }), 'GET');
  workbox.registerRoute(/^\/(src\/assets\/images|assets)\//i, new workbox.CacheFirst({
    "cacheName": "darajati-static-images",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 150,
      maxAgeSeconds: 2592000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
