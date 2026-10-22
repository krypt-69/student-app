package expo.modules.bleadvertiser

import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.BluetoothLeAdvertiser
import android.content.Context
import android.os.ParcelUuid
import android.util.Log
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

class BleAdvertiserModule : Module() {
  private var advertiser: BluetoothLeAdvertiser? = null
  private var advertiseCallback: AdvertiseCallback? = null
  private val TAG = "BleAdvertiserModule"

  override fun definition() = ModuleDefinition {
    Name("BleAdvertiser")

    AsyncFunction("startAdvertising") { sessionId: String, courseCode: String, lecturerId: String ->
      val context = appContext.reactContext ?: throw Exception("No context")
      val bluetoothManager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
      val bluetoothAdapter = bluetoothManager.adapter
        ?: throw Exception("Bluetooth not available")

      if (!bluetoothAdapter.isEnabled) {
        throw Exception("Bluetooth is not enabled")
      }

      advertiser = bluetoothAdapter.bluetoothLeAdvertiser
        ?: throw Exception("BLE advertising not supported on this device")

      // Stop any existing advertising first
      advertiseCallback?.let {
        try { advertiser?.stopAdvertising(it) } catch (e: Exception) {}
      }

      // Use sessionId as raw payload — take first 8 bytes max
      val payload = sessionId.take(8)
      val payloadBytes = payload.toByteArray(Charsets.UTF_8)

      Log.d(TAG, "Starting advertising with payload: $payload (${payloadBytes.size} bytes)")

      val settings = AdvertiseSettings.Builder()
        .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
        .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH)
        .setConnectable(false)
        .setTimeout(0)
        .build()

      val serviceUUID = ParcelUuid(UUID.fromString("12345678-1234-1234-1234-123456789012"))

      val data = AdvertiseData.Builder()
        .addServiceData(serviceUUID, payloadBytes)
        .setIncludeDeviceName(false)
        .setIncludeTxPowerLevel(false)
        .build()

      advertiseCallback = object : AdvertiseCallback() {
        override fun onStartSuccess(settingsInEffect: AdvertiseSettings) {
          Log.d(TAG, "BLE Advertising started successfully — sessionId: $sessionId payload: $payload")
        }
        override fun onStartFailure(errorCode: Int) {
          Log.e(TAG, "BLE Advertising failed: $errorCode payload: $payload size: ${payloadBytes.size}")
        }
      }

      advertiser?.startAdvertising(settings, data, advertiseCallback)
        ?: throw Exception("Failed to start advertising")
    }

    AsyncFunction("stopAdvertising") {
      advertiseCallback?.let {
        try {
          advertiser?.stopAdvertising(it)
          Log.d(TAG, "BLE Advertising stopped")
        } catch (e: Exception) {
          Log.e(TAG, "Stop advertising error: ${e.message}")
        }
      }
      advertiseCallback = null
      advertiser = null
    }

    AsyncFunction("isAdvertisingSupported") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      val bluetoothManager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
      val bluetoothAdapter = bluetoothManager.adapter ?: return@AsyncFunction false
      bluetoothAdapter.bluetoothLeAdvertiser != null
    }
  }
}
