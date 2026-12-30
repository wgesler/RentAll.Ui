import { provideZoneChangeDetection } from "@angular/core";
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';

// rentallexchange.com (no www) redirects to www, so a service worker saved there earlier can never update and keeps
// showing an old copy of the app. When the app runs there, remove that service worker and its saved files, then go to www.
const RETIRED_HOST = 'rentallexchange.com';
const CANONICAL_HOST = 'www.rentallexchange.com';

if (location.hostname === RETIRED_HOST) {
  const target = `https://${CANONICAL_HOST}${location.pathname}${location.search}${location.hash}`;
  const removeServiceWorkers = 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistrations().then(registrations => Promise.all(registrations.map(registration => registration.unregister()))) : Promise.resolve([]);
  const removeSavedFiles = 'caches' in window ? caches.keys().then(keys => Promise.all(keys.map(key => caches.delete(key)))) : Promise.resolve([]);
  Promise.all([removeServiceWorkers, removeSavedFiles]).catch(() => undefined).finally(() => location.replace(target));
} else {
  bootstrapApplication(AppComponent, {...appConfig, providers: [provideZoneChangeDetection(), ...appConfig.providers]})
    .catch(console.error);
}
