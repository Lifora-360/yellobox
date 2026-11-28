import { Button, Card, Screen, Text, space, useTheme } from '@yellobox/ui';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { View } from 'react-native';

/**
 * Live in-app camera that reads seal QR codes. Nothing here opens the photo gallery.
 * In phase 2 a scan is checked against the order's expected seal before the step can continue.
 */
export default function Scan() {
  const t = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [code, setCode] = useState<string | null>(null);

  if (!permission) return <Screen><Text muted>Checking camera access…</Text></Screen>;

  if (!permission.granted) {
    return (
      <Screen>
        <Text variant="title">Scan a seal</Text>
        <Card>
          <Text>The camera is needed to scan seals and take evidence photos.</Text>
          <Button title="Allow camera" icon="camera-outline" onPress={requestPermission} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      <Text variant="title">Scan a seal</Text>
      <View style={{ flex: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: '#000' }}>
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={code ? undefined : ({ data }) => setCode(data.replace(/^YBSEAL:/i, '').trim().toUpperCase())}
        />
      </View>
      {code ? (
        <Card>
          <Text variant="label" muted>Seal read</Text>
          <Text variant="title" color={t.success}>{code}</Text>
          <View style={{ gap: space.sm }}>
            <Button title="Scan another" kind="secondary" onPress={() => setCode(null)} />
          </View>
        </Card>
      ) : (
        <Text muted style={{ textAlign: 'center' }}>Point the camera at the QR code on the seal.</Text>
      )}
    </Screen>
  );
}
