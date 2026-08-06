// ============================================================
// Service Worker for WB Teacher Utility PWA
// Version: 1.0.0
// ============================================================

const CACHE_NAME = 'wb-teacher-utility-v1';
const ASSETS_CACHE = 'wb-teacher-assets-v1';
const API_CACHE = 'wb-teacher-api-v1';

// URLs to cache on install
const urlsToCache = [
  '/',
  '/index.html',
  '/manifest.json',
  // Add offline fallback page
  '/offline.html'
];

// Assets to cache (CSS, JS, fonts, etc.)
const assetsToCache = [
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://unpkg.com/react@18/umd/react.production.min.js',
  'https://unpkg.com/react-dom@18/umd/react-dom.production.min.js',
  'https://unpkg.com/react-router-dom@6.20.0/dist/react-router-dom.min.js',
  'https://unpkg.com/react-hook-form@7.47.0/dist/index.umd.min.js'
];

// ============================================================
// INSTALL EVENT
// ============================================================
self.addEventListener('install', event => {
  console.log('[Service Worker] Installing...');
  
  event.waitUntil(
    Promise.all([
      // Cache main app files
      caches.open(CACHE_NAME)
        .then(cache => {
          console.log('[Service Worker] Caching app files...');
          return cache.addAll(urlsToCache);
        })
        .catch(error => {
          console.error('[Service Worker] Failed to cache app files:', error);
        }),
      
      // Cache external assets
      caches.open(ASSETS_CACHE)
        .then(cache => {
          console.log('[Service Worker] Caching assets...');
          return cache.addAll(assetsToCache);
        })
        .catch(error => {
          console.error('[Service Worker] Failed to cache assets:', error);
        })
    ])
  );
  
  // Force waiting service worker to become active
  self.skipWaiting();
});

// ============================================================
// ACTIVATE EVENT
// ============================================================
self.addEventListener('activate', event => {
  console.log('[Service Worker] Activating...');
  
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          // Delete old caches
          if (cacheName !== CACHE_NAME && 
              cacheName !== ASSETS_CACHE && 
              cacheName !== API_CACHE) {
            console.log('[Service Worker] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  
  // Take control of all clients immediately
  self.clients.claim();
});

// ============================================================
// FETCH EVENT
// ============================================================
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  
  // Skip cross-origin requests that aren't allowed
  if (event.request.url.startsWith('chrome-extension://')) {
    return;
  }
  
  // Handle API requests (for future cloud backup)
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(handleApiRequest(event.request));
    return;
  }
  
  // Handle navigation requests (HTML pages)
  if (event.request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(event.request));
    return;
  }
  
  // Handle asset requests (CSS, JS, images, etc.)
  event.respondWith(handleAssetRequest(event.request));
});

// ============================================================
// HANDLE NAVIGATION REQUESTS
// ============================================================
async function handleNavigationRequest(request) {
  try {
    // Try network first
    const networkResponse = await fetch(request);
    
    // Cache the response for future offline use
    if (networkResponse.status === 200) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.log('[Service Worker] Network failed, serving from cache');
    
    // Try cache
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // Return offline page as fallback
    const offlineResponse = await caches.match('/offline.html');
    if (offlineResponse) {
      return offlineResponse;
    }
    
    // Last resort: return a simple offline message
    return new Response(
      '<html><body style="text-align:center;padding:2rem;font-family:sans-serif;">' +
      '<h1>📱 Offline</h1>' +
      '<p>You are offline. Please check your internet connection.</p>' +
      '<p>WB Teacher Utility will work again when you go online.</p>' +
      '</body></html>',
      {
        headers: { 'Content-Type': 'text/html' }
      }
    );
  }
}

// ============================================================
// HANDLE ASSET REQUESTS
// ============================================================
async function handleAssetRequest(request) {
  // Try cache first for assets
  const cachedResponse = await caches.match(request);
  if (cachedResponse) {
    return cachedResponse;
  }
  
  try {
    // If not in cache, fetch from network
    const networkResponse = await fetch(request);
    
    // Cache successful responses
    if (networkResponse.status === 200) {
      const cache = await caches.open(ASSETS_CACHE);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    // Return a fallback for images
    if (request.url.match(/\.(png|jpg|jpeg|gif|svg|webp)$/i)) {
      return new Response(
        '<svg width="100" height="100" xmlns="http://www.w3.org/2000/svg">' +
        '<rect width="100" height="100" fill="#1e3a5f"/>' +
        '<text x="50" y="55" text-anchor="middle" fill="white" font-size="14">WB</text>' +
        '</svg>',
        {
          headers: { 'Content-Type': 'image/svg+xml' }
        }
      );
    }
    
    // Return empty response for other assets
    return new Response('', { status: 404 });
  }
}

// ============================================================
// HANDLE API REQUESTS (for future cloud backup)
// ============================================================
async function handleApiRequest(request) {
  try {
    // Try network first
    const response = await fetch(request);
    
    // Cache successful API responses (GET requests only)
    if (request.method === 'GET' && response.status === 200) {
      const cache = await caches.open(API_CACHE);
      cache.put(request, response.clone());
    }
    
    return response;
  } catch (error) {
    // Try cache for GET requests
    if (request.method === 'GET') {
      const cachedResponse = await caches.match(request);
      if (cachedResponse) {
        return cachedResponse;
      }
    }
    
    // Return error response
    return new Response(
      JSON.stringify({ error: 'Network error', offline: true }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}

// ============================================================
// MESSAGE EVENT (for PWA updates)
// ============================================================
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    console.log('[Service Worker] Skipping waiting...');
    self.skipWaiting();
  }
});

// ============================================================
// PUSH EVENT (for future notifications)
// ============================================================
self.addEventListener('push', event => {
  const options = {
    body: event.data ? event.data.text() : 'New update available!',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-96x96.png',
    vibrate: [200, 100, 200],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1
    },
    actions: [
      {
        action: 'open',
        title: 'Open App'
      },
      {
        action: 'close',
        title: 'Close'
      }
    ]
  };
  
  event.waitUntil(
    self.registration.showNotification('WB Teacher Utility', options)
  );
});

// ============================================================
// NOTIFICATION CLICK EVENT
// ============================================================
self.addEventListener('notificationclick', event => {
  event.notification.close();
  
  if (event.action === 'open') {
    event.waitUntil(
      clients.openWindow('/')
    );
  }
});

// ============================================================
// SYNC EVENT (for background sync)
// ============================================================
self.addEventListener('sync', event => {
  if (event.tag === 'sync-data') {
    event.waitUntil(
      // Handle background data sync here
      console.log('[Service Worker] Background sync triggered')
    );
  }
});

// ============================================================
// PERIODIC SYNC EVENT (for periodic updates)
// ============================================================
self.addEventListener('periodicsync', event => {
  if (event.tag === 'update-data') {
    event.waitUntil(
      // Handle periodic updates here
      console.log('[Service Worker] Periodic sync triggered')
    );
  }
});

console.log('[Service Worker] Initialized successfully!');
