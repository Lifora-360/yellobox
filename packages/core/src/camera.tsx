/**
 * Live camera pieces for the partner and station apps. Import from "@yellobox/core/src/camera"
 * (not the package index) so the customer app doesn't need expo-camera.
 * Nothing here opens the photo gallery: evidence must be taken on the spot.
 */
import { Button, Card, Field, Text, space } from '@yellobox/ui';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { cleanSeal } from './flow';

function NeedCamera({ request }: { request: () => void }) {
  return (
    <Card>
      <Text>The camera is needed to scan seals and take evidence photos.</Text>
      <Button title="Allow camera" icon="camera-outline" onPress={request} />
    </Card>
  );
}

/** Scan a seal QR. `allowTyping` shows a box to type the code when the station allows it. */
export function SealScanner({ onScan, onCancel, allowTyping, hint }: { onScan: (code: string) => void; onCancel?: () => void; allowTyping?: boolean; hint?: string }) {
  const [permission, request] = useCameraPermissions();
  const [done, setDone] = useState(false);
  const [typed, setTyped] = useState('');
  if (!permission) return <Text muted>Checking camera access…</Text>;
  if (!permission.granted) return <NeedCamera request={request} />;
  return (
    <View style={{ gap: space.md }}>
      <View style={{ height: 300, borderRadius: 24, overflow: 'hidden', backgroundColor: '#000' }}>
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={
            done
              ? undefined
              : ({ data }) => {
                  setDone(true);
                  onScan(cleanSeal(data));
                }
          }
        />
      </View>
      <Text muted style={{ textAlign: 'center' }}>{hint ?? 'Point the camera at the QR code on the seal.'}</Text>
      {allowTyping ? (
        <View style={{ gap: space.sm }}>
          <Field label="Or type the seal code" autoCapitalize="characters" value={typed} onChangeText={setTyped} />
          <Button title="Use this code" kind="secondary" disabled={cleanSeal(typed).length < 4} onPress={() => onScan(cleanSeal(typed))} />
        </View>
      ) : null}
      {onCancel ? <Button title="Cancel" kind="secondary" onPress={onCancel} /> : null}
    </View>
  );
}

/** Take one photo with the live camera. */
export function EvidenceCamera({ onTaken, onCancel, hint }: { onTaken: (uri: string) => void; onCancel?: () => void; hint?: string }) {
  const [permission, request] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  if (!permission) return <Text muted>Checking camera access…</Text>;
  if (!permission.granted) return <NeedCamera request={request} />;
  return (
    <View style={{ gap: space.md }}>
      <View style={{ height: 380, borderRadius: 24, overflow: 'hidden', backgroundColor: '#000' }}>
        <CameraView ref={cam} style={{ flex: 1 }} facing="back" />
      </View>
      {hint ? <Text muted style={{ textAlign: 'center' }}>{hint}</Text> : null}
      <Button
        title="Take photo"
        icon="camera"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          try {
            const pic = await cam.current?.takePictureAsync({ quality: 0.6, skipProcessing: false });
            if (pic?.uri) onTaken(pic.uri);
          } finally {
            setBusy(false);
          }
        }}
      />
      {onCancel ? <Button title="Cancel" kind="secondary" onPress={onCancel} /> : null}
    </View>
  );
}
