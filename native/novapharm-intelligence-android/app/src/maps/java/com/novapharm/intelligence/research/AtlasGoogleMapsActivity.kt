package com.novapharm.intelligence.research

import android.app.Activity
import android.animation.ValueAnimator
import android.view.Gravity
import android.view.View
import android.widget.HorizontalScrollView
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.MapView
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.MarkerOptions

/** Opt-in public reference imagery; not an authenticated medicine-data client. */
class AtlasGoogleMapsActivity : Activity() {
    private var mapView: MapView? = null
    private var googleMap: GoogleMap? = null
    private var hybrid = true

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        hybrid = savedInstanceState?.getBoolean("atlas_hybrid", true) ?: true
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        setContentView(layout)
        val dp = resources.displayMetrics.density
        val pad = (16 * dp).toInt()
        val header = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(pad, pad / 2, pad, pad / 2) }
        header.addView(Button(this).apply { text = "Return to Atlas"; setOnClickListener { finish() } })
        val status = TextView(this).apply {
            text = "Public reference geography only"
            textSize = 14f
            setPadding(pad, 0, 0, 0)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        header.addView(status, LinearLayout.LayoutParams(0, -2, 1f))
        layout.addView(header)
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
        layout.addView(TextView(this).apply {
            text = label.ifBlank { "Selected market" }
            textSize = 23f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setPadding(pad, pad / 2, pad, 0)
            if (android.os.Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
        })
        val modeLabel = TextView(this).apply {
            text = if (hybrid) "ATLAS / SATELLITE AND ROADS" else "ATLAS / ROAD MAP"
            textSize = 12f
            setPadding(pad, pad / 4, pad, pad / 2)
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        layout.addView(modeLabel)
        val toolbar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(pad / 2, 0, pad / 2, 0) }
        fun move(zoom: Float, tilt: Float = 0f) {
            val map = googleMap ?: return
            val camera = CameraPosition.Builder().target(point).zoom(zoom).tilt(tilt).bearing(0f).build()
            val update = CameraUpdateFactory.newCameraPosition(camera)
            if (ValueAnimator.areAnimatorsEnabled()) map.animateCamera(update) else map.moveCamera(update)
        }
        fun control(label: String, action: () -> Unit) = Button(this).apply {
            text = label
            minHeight = (48 * dp).toInt()
            isEnabled = false
            setOnClickListener { action() }
        }
        toolbar.addView(control("World") { move(2f) })
        toolbar.addView(control("Market") { move(5f) })
        toolbar.addView(control("Local terrain") { move(15f, 50f) })
        toolbar.addView(Button(this).apply {
            text = if (hybrid) "Road map" else "Satellite"
            minHeight = (48 * dp).toInt()
            isEnabled = false
            setOnClickListener {
                hybrid = !hybrid
                text = if (hybrid) "Road map" else "Satellite"
                modeLabel.text = if (hybrid) "ATLAS / SATELLITE AND ROADS" else "ATLAS / ROAD MAP"
                googleMap?.mapType = if (hybrid) GoogleMap.MAP_TYPE_HYBRID else GoogleMap.MAP_TYPE_NORMAL
            }
        })
        layout.addView(HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(toolbar) })
        val view = MapView(this)
        mapView = view
        layout.addView(view, LinearLayout.LayoutParams(-1, 0, 1f))
        view.onCreate(savedInstanceState?.getBundle("atlas_map"))
        status.text = "Loading Google Maps. Return to Atlas if imagery is unavailable."
        view.getMapAsync { map ->
            if (isFinishing || isDestroyed) return@getMapAsync
            googleMap = map
            for (index in 0 until toolbar.childCount) toolbar.getChildAt(index).isEnabled = true
            map.uiSettings.isMyLocationButtonEnabled = false
            map.uiSettings.isMapToolbarEnabled = false
            map.uiSettings.isCompassEnabled = true
            map.mapType = if (hybrid) GoogleMap.MAP_TYPE_HYBRID else GoogleMap.MAP_TYPE_NORMAL
            map.addMarker(MarkerOptions().position(point).title(label).snippet("Public reference coordinate, not an observed value"))
            if (savedInstanceState?.getBundle("atlas_map") == null) {
                map.moveCamera(CameraUpdateFactory.newLatLngZoom(point, 5f))
            }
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
        outState.putBoolean("atlas_hybrid", hybrid)
        super.onSaveInstanceState(outState)
    }
}
