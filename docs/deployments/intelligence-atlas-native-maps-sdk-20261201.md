# Atlas native Google Maps SDK candidate

The default offline previews are unchanged. Android explicitly opts into the additional native SDK source/manifest with `-PnovaAtlasMaps=true`; iOS uses `xcodegen generate --spec project.maps.yml`. Both optional builds compile without a credential and must not initialize imagery until a credential is supplied. The external Maps link and offline reference map remain available. Google SDK controls and attribution are retained.

Android: enable Maps SDK for Android in the owner Google Cloud project. Use a separate key restricted to the actual application ID `com.novapharm.intelligence.research` and SHA-1 of the approved signing certificate. Provide through `NOVA_ATLAS_ANDROID_MAPS_KEY` in the authorised build environment. Do not reuse the web key. The SDK candidate adds network access only, not device location permissions. A private activity accepts public country reference coordinates.

iOS: enable Maps SDK for iOS. Use a separate key restricted to the final approved signed bundle identifier. Existing `com.example.NovaPharmNativePreview` is a preview identifier, not an approved production bundle ID. Provide `NOVA_ATLAS_IOS_MAPS_KEY` as a secure build setting with the approved bundle identifier at signing. No location request. Explicit imagery loading. The SDKs are pinned to Android 19.2.0 and iOS 10.0.0 for these compilation candidates; review supported versions before store release.

The optional SDKs provide road/hybrid imagery and reference markers. This is not parity with the JavaScript photorealistic globe, live pharmaceutical analytics, or authenticated native backend access. Validate device rendering, restricted credentials, provider billing/quotas, privacy manifests, dependency licenses, and release signing separately. CI compiles without keys and does not load billable maps. No backend or production access permissions changed.

References: https://developers.google.com/maps/documentation/android-sdk/start ; https://developers.google.com/maps/documentation/ios-sdk/config ; https://developers.google.com/maps/documentation/ios-sdk/map
