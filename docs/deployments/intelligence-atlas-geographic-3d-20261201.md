# Atlas Geographic Intelligence / 3D candidate

Owner-approved three-scale architecture based on NovaPharm_Atlas_V4_Geographic_Intelligence(1).html. Source-linked directory contains its 18 reference cities and three London institutions; approximate coordinates are not independently surveyed. Institution address and identity checked against UCLH, Guy's and St Thomas', and Francis Crick Institute official pages on 2026-12-01. No global institution coverage claimed.

Uses existing shared Google Maps JS loader and maps3d library (Map3DElement, interactive marker, flyCameraTo, flyCameraAround, stopCameraAnimation). Existing restricted web key, no extra API key or Tiles API. Explicit load action; reduced-motion preference respected; no geolocation. Real imagery coverage varies. On unsupported devices or failed initialization use 2D or independent map. Verify CSP, origin, billing quota and authenticated WebGL rendering before activation. 3D marker coordinates are directory references, not inferred relationships.

Institution profile: eight research modules with identity and address source links; all analytical modules explicitly unavailable. PANDORA scope and export include geographical context. The proposed knowledge graph starts with identity relationships only. Medicine-specific measurements, supply dependencies, real-time signals, forecasts, and global digital twin are unimplemented until admitted observations, durable storage, graph edges, data rights, validation and monitoring exist. No simulated values.

Official implementation references:
https://developers.google.com/maps/documentation/javascript/3d/overview
https://developers.google.com/maps/documentation/javascript/3d/animate-camera
https://developers.google.com/maps/documentation/javascript/examples/3d/marker-click-event
https://developers.google.com/maps/documentation/javascript/usage-and-billing
