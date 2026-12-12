import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Field, Modal, Tiles } from './ui.jsx';
import { sounds } from '../lib/audio.js';
import { useI18n } from '../lib/i18n.js';

const CUSTOM_BARCODES_KEY = 'fit-custom-barcodes-v1';

function readCustomBarcodes() {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_BARCODES_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveCustomBarcode(code, item) {
  try {
    const map = readCustomBarcodes();
    map[code] = item;
    localStorage.setItem(CUSTOM_BARCODES_KEY, JSON.stringify(map));
  } catch {}
}

/**
 * Open Food Facts API v2 üzerinden gerçek barkod besin değeri sorgular.
 */
async function fetchOpenFoodFactsProduct(code) {
  const clean = String(code || '').replace(/[^0-9A-Za-z]/g, '');
  if (!clean) return null;

  const custom = readCustomBarcodes()[clean];
  if (custom) return { ...custom, source: 'Senin kaydın' };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);
  try {
    const resp = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json?fields=product_name,product_name_tr,brands,nutriments,serving_quantity`,
      { signal: controller.signal }
    );
    if (!resp.ok) return null;
    const json = await resp.json();
    if (json?.status !== 1 || !json.product) return null;

    const p = json.product;
    const n = p.nutriments || {};
    const kcal = Math.round(
      Number(n['energy-kcal_100g'] ?? n['energy-kcal'] ?? (n.energy_100g ? n.energy_100g / 4.184 : 0))
    ) || 0;
    const protein = Math.round((Number(n.proteins_100g ?? n.proteins) || 0) * 10) / 10;
    const carbs = Math.round((Number(n.carbohydrates_100g ?? n.carbohydrates) || 0) * 10) / 10;
    const fat = Math.round((Number(n.fat_100g ?? n.fat) || 0) * 10) / 10;
    const rawName = p.product_name_tr || p.product_name || '';
    const brand = p.brands ? `${p.brands.split(',')[0].trim()} · ` : '';
    const name = `${brand}${rawName || `Ürün (${clean})`}`.trim();

    if (!rawName && kcal === 0 && protein === 0) return null;
    return {
      name,
      per100g: { calories: kcal, protein, carbs, fat },
      defaultGram: Number(p.serving_quantity) > 0 ? Math.min(1000, Math.round(Number(p.serving_quantity))) : 100,
      source: 'Open Food Facts'
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export default function BarcodeScannerModal({ onAddMeal, onClose }) {
  const { t } = useI18n();
  const [scanning, setScanning] = useState(true);
  const [lookingUp, setLookingUp] = useState(false);
  const [scannedProduct, setScannedProduct] = useState(null);
  const [portionGrams, setPortionGrams] = useState(100);
  const [notFoundCode, setNotFoundCode] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [cameraError, setCameraError] = useState('');

  // Bulunamayan barkodlar için dürüst manuel kayıt formu
  const [customName, setCustomName] = useState('');
  const [customCal, setCustomCal] = useState('');
  const [customPro, setCustomPro] = useState('');
  const [customCarb, setCustomCarb] = useState('');
  const [customFat, setCustomFat] = useState('');
  const [rememberBarcode, setRememberBarcode] = useState(true);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const busyDetectRef = useRef(false);

  const lookupBarcode = useCallback(async (code) => {
    const normalized = String(code || '').trim();
    if (!normalized || busyDetectRef.current) return;
    busyDetectRef.current = true;
    setLookingUp(true);
    setNotFoundCode('');

    const product = await fetchOpenFoodFactsProduct(normalized);
    setLookingUp(false);
    busyDetectRef.current = false;

    if (product) {
      sounds.success();
      setScannedProduct(product);
      setPortionGrams(product.defaultGram || 100);
      setScanning(false);
    } else {
      sounds.tap();
      setNotFoundCode(normalized);
      setCustomName('');
      setCustomCal('');
      setCustomPro('');
      setCustomCarb('');
      setCustomFat('');
      setPortionGrams(100);
      setScanning(false);
    }
  }, []);

  // Kamera ve varsa tarayıcının yerel optik BarcodeDetector döngüsünü başlat
  useEffect(() => {
    if (!scanning) return;
    let active = true;
    let scanInterval = null;

    async function startCamera() {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('NO_CAM');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }
        });
        if (!active) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }

        // Yerel BarcodeDetector yoksa (iOS WKWebView, bazı Android WebView'ler) ZXing WASM kullanılır
        const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
        let detector = null;
        try {
          if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
            const native = await window.BarcodeDetector.getSupportedFormats?.();
            if (!native || native.includes('ean_13')) detector = new window.BarcodeDetector({ formats });
          }
        } catch {
          detector = null;
        }
        if (!detector) {
          const { BarcodeDetector: ZXingDetector, setZXingModuleOverrides } = await import('barcode-detector/ponyfill');
          const { default: wasmUrl } = await import('zxing-wasm/reader/zxing_reader.wasm?url');
          setZXingModuleOverrides({
            locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path)
          });
          detector = new ZXingDetector({ formats });
        }
        if (!active) return;
        scanInterval = setInterval(async () => {
          if (!active || !videoRef.current || videoRef.current.readyState < 2 || busyDetectRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes && codes.length > 0 && codes[0].rawValue) {
              lookupBarcode(codes[0].rawValue);
            }
          } catch {}
        }, 350);
      } catch {
        if (active) {
          setCameraError(t('barcode.noDetector'));
        }
      }
    }

    startCamera();

    return () => {
      active = false;
      if (scanInterval) clearInterval(scanInterval);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, [scanning, lookupBarcode, t]);

  const handleManualSearch = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    lookupBarcode(manualCode.trim());
  };

  const scaledMacros = scannedProduct
    ? {
        name: `${scannedProduct.name} (${portionGrams}g)`,
        calories: Math.round((scannedProduct.per100g.calories * portionGrams) / 100),
        protein: Math.round(((scannedProduct.per100g.protein * portionGrams) / 100) * 10) / 10,
        carbs: Math.round(((scannedProduct.per100g.carbs * portionGrams) / 100) * 10) / 10,
        fat: Math.round(((scannedProduct.per100g.fat * portionGrams) / 100) * 10) / 10
      }
    : null;

  const confirmAdd = () => {
    if (!scaledMacros) return;
    sounds.success();
    onAddMeal(scaledMacros);
    onClose();
  };

  const handleSaveManualProduct = (e) => {
    e.preventDefault();
    if (!customName.trim()) return;
    const per100 = {
      calories: Number(customCal) || 0,
      protein: Number(customPro) || 0,
      carbs: Number(customCarb) || 0,
      fat: Number(customFat) || 0
    };
    if (rememberBarcode && notFoundCode) {
      saveCustomBarcode(notFoundCode, {
        name: customName.trim(),
        per100g: per100,
        defaultGram: 100
      });
    }
    sounds.success();
    const scale = (v) => Math.round(((v * portionGrams) / 100) * 10) / 10;
    onAddMeal({
      name: `${customName.trim()} (${portionGrams}g)`,
      calories: Math.round((per100.calories * portionGrams) / 100),
      protein: scale(per100.protein),
      carbs: scale(per100.carbs),
      fat: scale(per100.fat)
    });
    onClose();
  };

  const resetScanner = () => {
    setScannedProduct(null);
    setNotFoundCode('');
    setScanning(true);
  };

  const footer = scanning ? null : (
    <>
      <button type="button" className="fx-btn fx-btn--ghost" onClick={resetScanner}>
        Yeniden tara
      </button>
      {notFoundCode ? (
        <button type="submit" form="barcode-manual" className="fx-btn fx-btn--primary">
          {t('barcode.addMeal')}
        </button>
      ) : (
        <button type="button" className="fx-btn fx-btn--primary" onClick={confirmAdd} disabled={!portionGrams}>
          {t('barcode.addMeal')}
        </button>
      )}
    </>
  );

  return (
    <Modal title={t('barcode.title')} subtitle={scanning ? t('barcode.sub') : undefined} onClose={onClose} footer={footer}>
      {scanning ? (
        <>
          {cameraError ? (
            <p className="dz-msg dz-msg--warn" role="alert">{cameraError}</p>
          ) : (
            <div className="dz-scanBox">
              <video ref={videoRef} autoPlay playsInline muted aria-label="Kamera görüntüsü" />
              <span className="dz-scanFrame" aria-hidden="true" />
            </div>
          )}
          {lookingUp && <p className="dz-msg" role="status">{t('barcode.searching')}</p>}
          <form onSubmit={handleManualSearch} className="dz-joinRow">
            <Field label="Barkod numarası">
              <input
                className="dz-input"
                inputMode="numeric"
                autoComplete="off"
                placeholder="8690000000000"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
              />
            </Field>
            <button type="submit" className="fx-btn fx-btn--ghost" disabled={lookingUp || !manualCode.trim()}>
              Ara
            </button>
          </form>
        </>
      ) : notFoundCode ? (
        <form id="barcode-manual" onSubmit={handleSaveManualProduct} className="dz-stack">
          <p className="dz-msg dz-msg--warn" role="status">
            {notFoundCode} bulunamadı. Paketteki 100 g değerlerini girersen kaydedebilirsin.
          </p>
          <div className="dz-formGrid">
            <Field label="Ürün adı" wide>
              <input className="dz-input" placeholder="Örn: Protein bar" value={customName} onChange={(e) => setCustomName(e.target.value)} required />
            </Field>
            {[
              ['Kalori (100 g)', customCal, setCustomCal, true],
              ['Protein (g)', customPro, setCustomPro, true],
              ['Karbonhidrat (g)', customCarb, setCustomCarb, false],
              ['Yağ (g)', customFat, setCustomFat, false]
            ].map(([label, value, setValue, required]) => (
              <Field key={label} label={label}>
                <input
                  className="dz-input"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  required={required}
                />
              </Field>
            ))}
            <Field label="Yediğin miktar (g)" wide>
              <input
                className="dz-input"
                type="number"
                inputMode="numeric"
                min="1"
                max="2000"
                value={portionGrams || ''}
                onChange={(e) => setPortionGrams(Number(e.target.value) || 0)}
                required
              />
            </Field>
          </div>
          <label className="dz-checkLabel">
            <input type="checkbox" checked={rememberBarcode} onChange={(e) => setRememberBarcode(e.target.checked)} />
            <span>Bu barkodu sonraki taramalar için hatırla</span>
          </label>
        </form>
      ) : (
        <>
          <div>
            <h4 className="dz-h4">{scannedProduct.name}</h4>
            <p className="dz-footnote">Kaynak: {scannedProduct.source}</p>
          </div>
          <Field label={t('barcode.gramLabel')}>
            <input
              className="dz-input"
              type="number"
              inputMode="numeric"
              min="1"
              max="2000"
              value={portionGrams || ''}
              onChange={(e) => setPortionGrams(Number(e.target.value) || 0)}
            />
          </Field>
          <Tiles
            items={[
              ['Kalori', `${scaledMacros.calories} kcal`],
              ['Protein', `${scaledMacros.protein} g`],
              ['Karbonhidrat', `${scaledMacros.carbs} g`],
              ['Yağ', `${scaledMacros.fat} g`]
            ]}
          />
        </>
      )}
    </Modal>
  );
}
