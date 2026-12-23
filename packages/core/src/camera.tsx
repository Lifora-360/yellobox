/**
 * Live camera pieces for the partner and station apps. Import from "@yellobox/core/src/camera"
 * (not the package index) so the customer app doesn't need expo-camera.
 * Nothing here opens the photo gallery: evidence must be taken on the spot.
 */
import { Button, Card, Field, Text, brand, radius, space } from '@yellobox/ui';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { cleanSeal } from './flow';

/** Four corners that show where to hold the seal. */
function Corners() {
  const c = { position: 'absolute', width: 44, height: 44, borderColor: brand.crate } as const;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 200, height: 200 }}>
        <View style={[c, { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 16 }]} />
        <View style={[c, { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 16 }]} />
        <View style={[c, { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 16 }]} />
        <View style={[c, { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 16 }]} />
      </View>
    </View>
  );
}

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
      <Field label="Seal number" hint="Printed under the QR code." autoCapitalize="characters" autoCorrect={false} value={typed} onChangeText={setTyped} placeholder="TEST-001" error={typed.length > 3 && !SEAL_RE.test(code) ? 'Use letters, numbers and dashes, 4 to 32 long.' : undefined} />
      <Button
        title="Use this number"
        disabled={done || !SEAL_RE.test(code)}
        onPress={() => {
          setDone(true);
          onScan(code);
        }}
      />
    </Card>
  );

  return (
    <View style={{ gap: space.lg }}>
      {!permission ? (
        <Text muted>Checking camera access…</Text>
      ) : !permission.granted ? (
        <NeedCamera request={request} />
      ) : (
        <>
          <View style={{ height: 320, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#000' }}>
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
            <Corners />
          </View>
          <Text muted style={{ textAlign: 'center' }}>{note ?? hint ?? 'Point the camera at the QR code on the seal.'}</Text>
        </>
      )}
      {typing}
      {onCancel ? <Button title="Cancel" kind="quiet" onPress={onCancel} /> : null}
    </View>
  );
}

/** Take one photo with the live camera. */
export function EvidenceCamera({ onTaken, onCancel, hint }: { onTaken: (uri: string) => void; onCancel?: () => void; hint?: string }) {
  const [permission, request] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  const { height } = useWindowDimensions();
  if (!permission) return <Text muted>Checking camera access…</Text>;
  if (!permission.granted) return <NeedCamera request={request} />;
  return (
    <View style={{ gap: space.md }}>
      <View style={{ height: Math.round(height * 0.56), borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#000' }}>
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
      {onCancel ? <Button title="Cancel" kind="quiet" onPress={onCancel} /> : null}
    </View>
  );
}
