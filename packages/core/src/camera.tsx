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

const SEAL_RE = /^[A-Z0-9-]{4,32}$/;

/**
 * Scan a seal QR, or type the code printed on the seal when the QR won't scan.
 * A QR that isn't a YelloBox seal is ignored here, with a note, so the person can try again.
 */
export function SealScanner({ onScan, onCancel, hint }: { onScan: (code: string) => void; onCancel?: () => void; allowTyping?: boolean; hint?: string }) {
  const [permission, request] = useCameraPermissions();
  const [done, setDone] = useState(false);
  const [paused, setPaused] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const code = cleanSeal(typed);

  const typing = (
    <Card>
      <Text variant="heading">Or type the seal number</Text>
      <Text variant="small" muted>It’s printed under the QR, for example TEST-001.</Text>
      <Field label="Seal number" autoCapitalize="characters" autoCorrect={false} value={typed} onChangeText={setTyped} placeholder="TEST-001" />
      {typed && !SEAL_RE.test(code) ? <Text variant="small" muted>Use letters, numbers and dashes, 4 to 32 long.</Text> : null}
      <Button
        title="Use this number"
        icon="checkmark"
        disabled={done || !SEAL_RE.test(code)}
        onPress={() => {
          setDone(true);
          onScan(code);
        }}
      />
    </Card>
  );

  return (
    <View style={{ gap: space.md }}>
      {!permission ? (
        <Text muted>Checking camera access…</Text>
      ) : !permission.granted ? (
        <NeedCamera request={request} />
      ) : (
        <>
          <View style={{ height: 280, borderRadius: 24, overflow: 'hidden', backgroundColor: '#000' }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={
                done || paused
                  ? undefined
                  : ({ data }) => {
                      const c = cleanSeal(data);
                      if (!SEAL_RE.test(c)) {
                        setNote('That QR isn’t a YelloBox seal. Point at the seal’s QR, or type the number below.');
                        setPaused(true);
                        setTimeout(() => setPaused(false), 2000);
                        return;
                      }
                      setDone(true);
                      onScan(c);
                    }
              }
            />
          </View>
          <Text muted style={{ textAlign: 'center' }}>{note ?? hint ?? 'Point the camera at the QR code on the seal.'}</Text>
        </>
      )}
      {typing}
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
