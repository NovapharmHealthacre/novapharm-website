package com.novapharm.intelligence.research

import android.app.Activity
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.MapView
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.MarkerOptions

/** Opt-in public reference imagery; not an authenticated medicine-data client. */
class AtlasGoogleMapsActivity : Activity() {
    private var mapView: MapView? = null
    private var googleMap: GoogleMap? = null
    private var hybrid = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        setContentView(layout)
        layout.addView(Button(this).apply { text = "Return to Atlas"; setOnClickListener { finish() } })
        val status = TextView(this).apply { text = "Public reference geography only" }
        layout.addView(status)
        val key = packageManager.getApplicationInfo(packageName, android.content.pm.PackageManager.GET_META_DATA).metaData
            ?.getString("com.google.android.geo.API_KEY").orEmpty()
        val lat = intent.getDoubleExtra("atlas_lat", Double.NaN)
        val lon = intent.getDoubleExtra("atlas_lon", Double.NaN)
        val label = intent.getStringExtra("atlas_name").orEmpty().take(120)
        if (!key.startsWith("AIza") || key.length < 30 || !lat.isFinite() || !lon.isFinite() || lat !in -90.0..90.0 || lon !in -180.0..180.0) {
            status.text = "Native Maps credentials or coordinates are not configured. Return to the offline Atlas."
            return
        }
        val point = LatLng(lat, lon)
        layout.addView(Button(this).apply { text = "Satellite / road"; setOnClickListener {
            hybrid = !hybrid
            googleMap?.mapType = if (hybrid) GoogleMap.MAP_TYPE_HYBRID else GoogleMap.MAP_TYPE_NORMAL
        } })
        layout.addView(Button(this).apply { text = "Focus selected market"; setOnClickListener {
            googleMap?.animateCamera(CameraUpdateFactory.newLatLngZoom(point, 5f))
        } })
        val view = MapView(this)
        mapView = view
        layout.addView(view, LinearLayout.LayoutParams(-1, 0, 1f))
        view.onCreate(savedInstanceState?.getBundle("atlas_map"))
        status.text = "Loading Google Maps. Return to Atlas if imagery is unavailable."
        view.getMapAsync { map ->
            if (isFinishing || isDestroyed) return@getMapAsync
            googleMap = map
            map.uiSettings.isMyLocationButtonEnabled = false
            map.uiSettings.isMapToolbarEnabled = false
            map.addMarker(MarkerOptions().position(point).title(label).snippet("Public reference coordinate, not an observed value"))
            map.moveCamera(CameraUpdateFactory.newLatLngZoom(point, 5f))
            map.setOnMapLoadedCallback { status.text = "Google Maps imagery loaded. Independent reference marker only." }
        }
    }
    override fun onStart() { super.onStart(); mapView?.onStart() }
    override fun onResume() { super.onResume(); mapView?.onResume() }
    override fun onPause() { mapView?.onPause(); super.onPause() }
    override fun onStop() { mapView?.onStop(); super.onStop() }
    override fun onDestroy() { mapView?.onDestroy(); mapView = null; googleMap = null; super.onDestroy() }
    override fun onLowMemory() { super.onLowMemory(); mapView?.onLowMemory() }
    override fun onSaveInstanceState(outState: Bundle) {
        val state = Bundle()
        mapView?.onSaveInstanceState(state)
        outState.putBundle("atlas_map", state)
        super.onSaveInstanceState(outState)
    }
}
