import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Location from "expo-location";
import * as MediaLibrary from "expo-media-library";
import { captureRef } from "react-native-view-shot";

type WeatherInfo = {
  temperature: number;
  weatherLabel: string;
};

function mapWeatherCode(code: number): string {
  if (code === 0) return "Cerah";
  if ([1, 2].includes(code)) return "Cerah Berawan";
  if (code === 3) return "Berawan";
  if ([45, 48].includes(code)) return "Berkabut";
  if ([51, 53, 55, 56, 57].includes(code)) return "Gerimis";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Hujan";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Salju";
  if ([95, 96, 99].includes(code)) return "Badai Petir";
  return "Tidak Diketahui";
}

function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export default function App() {
  const cameraRef = useRef<CameraView | null>(null);
  const stampedPhotoRef = useRef<View | null>(null);

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [capturedAt, setCapturedAt] = useState(new Date());
  const [locationText, setLocationText] = useState("Mengambil lokasi...");
  const [coordsText, setCoordsText] = useState("");
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [saving, setSaving] = useState(false);
  const [facing, setFacing] = useState<"back" | "front">("back");

  const fetchLocationAndWeather = useCallback(async () => {
    setLoadingMeta(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLocationText("Izin lokasi ditolak");
        setWeather(null);
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = position.coords;
      setCoordsText(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);

      const places = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (places.length > 0) {
        const place = places[0];
        const parts = [
          place.street,
          place.district || place.subregion,
          place.city || place.region,
        ].filter(Boolean);
        setLocationText(parts.join(", ") || "Lokasi terdeteksi");
      } else {
        setLocationText("Lokasi terdeteksi");
      }

      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}` +
        `&longitude=${longitude}&current=temperature_2m,weather_code&timezone=auto`;
      const response = await fetch(url);
      if (!response.ok) throw new Error("Gagal mengambil data cuaca");
      const data = await response.json();

      if (data?.current) {
        setWeather({
          temperature: Math.round(data.current.temperature_2m),
          weatherLabel: mapWeatherCode(data.current.weather_code),
        });
      } else {
        setWeather(null);
      }
    } catch (error) {
      console.error(error);
      setLocationText("Gagal memuat lokasi/cuaca");
      setWeather(null);
    } finally {
      setLoadingMeta(false);
    }
  }, []);

  useEffect(() => {
    fetchLocationAndWeather();
    const timer = setInterval(() => {
      if (!photoUri) setCapturedAt(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, [fetchLocationAndWeather, photoUri]);

  const handleTakePhoto = async () => {
    if (!cameraRef.current) return;
    try {
      setCapturedAt(new Date());
      await fetchLocationAndWeather();
      const picture = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        skipProcessing: false,
      });
      if (picture?.uri) setPhotoUri(picture.uri);
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Gagal mengambil foto.");
    }
  };

  const handleSaveStampedPhoto = async () => {
    if (!stampedPhotoRef.current) return;
    try {
      setSaving(true);
      const permission = await MediaLibrary.requestPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Izin diperlukan", "Izinkan akses galeri untuk menyimpan foto.");
        return;
      }

      const uri = await captureRef(stampedPhotoRef.current, {
        format: "jpg",
        quality: 0.92,
        result: "tmpfile",
      });
      await MediaLibrary.saveToLibraryAsync(uri);
      Alert.alert("Berhasil", "Foto beserta jam, lokasi, dan cuaca tersimpan ke galeri.");
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Gagal menyimpan foto.");
    } finally {
      setSaving(false);
    }
  };

  if (!cameraPermission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#fff" />
      </View>
    );
  }

  if (!cameraPermission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.permText}>Aplikasi membutuhkan izin kamera.</Text>
        <TouchableOpacity style={styles.btn} onPress={requestCameraPermission}>
          <Text style={styles.btnText}>Berikan Izin Kamera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      {!photoUri ? (
        <View style={styles.cameraWrapper}>
          <CameraView ref={cameraRef} style={styles.camera} facing={facing}>
            <View style={styles.topBar}>
              <TouchableOpacity
                style={styles.smallBtn}
                onPress={() => setFacing((current) => (current === "back" ? "front" : "back"))}
              >
                <Text style={styles.smallBtnText}>Ganti Kamera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.smallBtn} onPress={fetchLocationAndWeather}>
                <Text style={styles.smallBtnText}>Refresh Info</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.stampCard}>
              <Text style={styles.stampTime}>🕒 {formatDateTime(capturedAt)}</Text>
              <Text style={styles.stampLocation}>📍 {locationText}</Text>
              {!!coordsText && <Text style={styles.stampCoords}>GPS: {coordsText}</Text>}
              <Text style={styles.stampWeather}>
                {loadingMeta
                  ? "Memuat cuaca..."
                  : weather
                    ? `🌡️ ${weather.temperature}°C • ${weather.weatherLabel}`
                    : "Cuaca tidak tersedia"}
              </Text>
            </View>
          </CameraView>

          <View style={styles.controls}>
            <TouchableOpacity style={styles.captureBtn} onPress={handleTakePhoto}>
              <View style={styles.captureInner} />
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.previewContainer}>
          <View ref={stampedPhotoRef} collapsable={false} style={styles.stampedFrame}>
            <Image source={{ uri: photoUri }} style={styles.previewImage} resizeMode="cover" />
            <View style={styles.stampCard}>
              <Text style={styles.stampTime}>🕒 {formatDateTime(capturedAt)}</Text>
              <Text style={styles.stampLocation}>📍 {locationText}</Text>
              {!!coordsText && <Text style={styles.stampCoords}>GPS: {coordsText}</Text>}
              <Text style={styles.stampWeather}>
                {weather
                  ? `🌡️ ${weather.temperature}°C • ${weather.weatherLabel}`
                  : "Cuaca tidak tersedia"}
              </Text>
            </View>
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.actionBtn, styles.retakeBtn]}
              onPress={() => setPhotoUri(null)}
              disabled={saving}
            >
              <Text style={styles.btnText}>Ulangi</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, styles.saveBtn]}
              onPress={handleSaveStampedPhoto}
              disabled={saving}
            >
              <Text style={styles.btnText}>{saving ? "Menyimpan..." : "Simpan ke Galeri"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  center: {
    flex: 1,
    backgroundColor: "#111",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  permText: { color: "#fff", fontSize: 16, marginBottom: 16, textAlign: "center" },
  cameraWrapper: { flex: 1 },
  camera: { flex: 1, justifyContent: "space-between", padding: 16 },
  topBar: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  smallBtn: {
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  smallBtnText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  stampCard: {
    backgroundColor: "rgba(15, 23, 42, 0.82)",
    borderRadius: 12,
    padding: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#38bdf8",
    gap: 4,
  },
  stampTime: { color: "#f8fafc", fontSize: 14, fontWeight: "700" },
  stampLocation: { color: "#e2e8f0", fontSize: 13 },
  stampCoords: { color: "#cbd5e1", fontSize: 11 },
  stampWeather: { color: "#7dd3fc", fontSize: 13, fontWeight: "600" },
  controls: {
    height: 100,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  captureBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  captureInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: "#fff" },
  previewContainer: { flex: 1, justifyContent: "space-between", padding: 12 },
  stampedFrame: {
    flex: 1,
    borderRadius: 14,
    overflow: "hidden",
    justifyContent: "flex-end",
    padding: 14,
    position: "relative",
  },
  previewImage: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  actionRow: { flexDirection: "row", gap: 12, paddingTop: 12 },
  actionBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  retakeBtn: { backgroundColor: "#334155" },
  saveBtn: { backgroundColor: "#0284c7" },
  btn: {
    backgroundColor: "#0284c7",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
