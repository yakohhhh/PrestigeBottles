"use client";

import React, { useState, useRef, useEffect } from "react";
import { Upload, Camera, Loader2, CheckCircle, AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getApiBase } from "@/lib/api-base";

const API_BASE = getApiBase();

interface ScanResult {
  bottle: {
    id: string;
    nom: string;
    appellation: string;
    region: string;
    millesime: string;
    quantite: number;
    valeurUnitaire: number;
    confiance: number;
    liquidite: number;
    tendance12m: number;
    addedAt: string;
  };
  scanResult: {
    scanData: {
      rawText: string;
      confidence: number;
      detectedDomain: string;
      detectedVintage: number | null;
      detectedAppellation: string;
      detectedRegion: string;
      detectedQuality: string;
      scannedAt: string;
    };
    valuation: {
      estimatedLow: number;
      estimatedHigh: number;
      estimatedMid: number;
      liquidityScore: number;
      marketTrend: string;
      confidence: number;
    };
  };
}

interface OcrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (result: ScanResult) => void;
}

export function OcrScannerModal({
  isOpen,
  onClose,
  onSuccess,
}: OcrScannerModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [quantite, setQuantite] = useState("1");
  const [cameraLoading, setCameraLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [usingCamera, setUsingCamera] = useState(false);

  // Cleanup caméra quand le modal se ferme
  useEffect(() => {
    const video = videoRef.current;
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (video) {
        video.srcObject = null;
      }
      setUsingCamera(false);
    };
  }, []);

  // Fermer la caméra quand le modal se ferme : le nettoyage de l'ouverture
  // précédente s'exécute au passage de isOpen à false. Le modal ne rend alors
  // plus rien, la balise vidéo disparaît avec lui.
  useEffect(() => {
    if (!isOpen) return;
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      setUsingCamera(false);
    };
  }, [isOpen]);

  const handleFileSelect = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Veuillez sélectionner une image");
      return;
    }

    await processImage(file);
  };

  const processImage = async (file: File) => {
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const formData = new FormData();
      formData.append("image", file);

      const response = await fetch(
        `${API_BASE}/scan-and-add?quantite=${quantite}`,
        {
          method: "POST",
          body: formData,
        }
      );

      if (!response.ok) {
        throw new Error(`Erreur API: ${response.statusText}`);
      }

      const data: ScanResult = await response.json();
      setResult(data);
      setSuccess(true);

      if (onSuccess) {
        onSuccess(data);
      }

      // Fermer après 3 secondes
      setTimeout(() => {
        onClose();
        setSuccess(false);
        setResult(null);
      }, 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  };

  const startCamera = async () => {
    setCameraLoading(true);
    setError(null);

    try {
      // Vérifier le support du navigateur
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Votre navigateur ne supporte pas l'accès à la caméra");
      }

      // Arrêter tout stream existant
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      let stream: MediaStream | null = null;

      // Essayer d'abord avec la caméra avant (pour ordinateurs)
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
      } catch {
        // Si caméra avant ne marche pas, essayer caméra arrière (pour téléphones)
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: "environment",
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
        } catch {
          // Si ni l'un ni l'autre ne marche, essayer sans spécifier facingMode
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
        }
      }

      if (!stream) {
        throw new Error("Impossible d'accéder à la caméra");
      }

      streamRef.current = stream;

      // D'abord afficher l'interface caméra
      setUsingCamera(true);

      // Puis attacher le stream - petit délai pour laisser React rendre
      await new Promise((resolve) => setTimeout(resolve, 100));

      if (videoRef.current) {
        videoRef.current.srcObject = stream;

        // Essayer de jouer la vidéo immédiatement
        try {
          const playPromise = videoRef.current.play();
          if (playPromise !== undefined) {
            await playPromise;
          }
        } catch (playErr) {
          console.warn("Erreur lors du play vidéo:", playErr);
        }
      }

      setCameraLoading(false);
    } catch (err) {
      const errorMessage = getErrorMessage(err);
      setError(errorMessage);
      console.error("Camera error:", err);
      setUsingCamera(false);
      setCameraLoading(false);
    }
  };

  const getErrorMessage = (err: unknown): string => {
    const e = err as { name?: string; message?: string };
    if (e.name === "NotAllowedError" || e.name === "PermissionDeniedError") {
      return "Accès caméra refusé. Allez dans les paramètres de votre navigateur et autorisez l'accès à la caméra pour ce site.";
    } else if (e.name === "NotFoundError" || e.name === "DevicesNotFoundError") {
      return "Aucune caméra détectée. Vérifiez que votre webcam est connectée et fonctionnelle.";
    } else if (e.name === "NotSupportedError") {
      return "Votre navigateur ne supporte pas l'accès à la caméra. Utilisez Chrome, Firefox, Edge ou Safari.";
    } else if (e.name === "OverconstrainedError") {
      return "Les paramètres de caméra ne sont pas supportés. Vérifiez les paramètres résolution.";
    } else if (e.message) {
      return e.message;
    }
    return "Impossible d'accéder à la caméra";
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setUsingCamera(false);
  };

  const capturePhoto = async () => {
    if (videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext("2d");
      if (context) {
        context.drawImage(
          videoRef.current,
          0,
          0,
          canvasRef.current.width,
          canvasRef.current.height
        );

        canvasRef.current.toBlob((blob) => {
          if (blob) {
            processImage(new File([blob], "capture.jpg", { type: "image/jpeg" }));
            stopCamera();
          }
        }, "image/jpeg");
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg max-w-md w-full p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-charcoal">
            Scanner une étiquette
          </h2>
          <button
            onClick={onClose}
            className="text-slate hover:text-charcoal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success state */}
        {success && result && (
          <div className="space-y-4">
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
              <CheckCircle className="w-8 h-8 text-green-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-green-900">
                Bouteille ajoutée avec succès!
              </p>
              <p className="text-xs text-green-700 mt-2">
                {result.bottle.nom} {result.bottle.millesime}
              </p>
              <p className="text-xs text-green-600 mt-1">
                Confiance: {Math.round(result.bottle.confiance)}%
              </p>
            </div>
          </div>
        )}

        {/* Error state */}
        {error && !success && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
            <div className="flex gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-red-900">Erreur</p>
                <p className="text-sm text-red-700 mt-1 whitespace-pre-wrap leading-relaxed">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div className="text-center py-8">
            <Loader2 className="w-8 h-8 animate-spin text-wine mx-auto mb-2" />
            <p className="text-sm text-slate">Analyse de l&apos;image...</p>
          </div>
        )}

        {/* Camera view */}
        {usingCamera && !loading && !success && (
          <div className="space-y-4">
            <div className="relative bg-black rounded-lg overflow-hidden" style={{ aspectRatio: "4/3" }}>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                className="w-full h-full object-cover"
                style={{ transform: "scaleX(-1)" }}
              />
            </div>
            <canvas
              ref={canvasRef}
              width={400}
              height={300}
              className="hidden"
            />
            <div className="flex gap-2">
              <Button
                onClick={capturePhoto}
                className="flex-1 bg-wine hover:bg-wine-hover text-white"
              >
                <Camera className="w-4 h-4 mr-1" />
                Capturer
              </Button>
              <Button
                onClick={stopCamera}
                variant="outline"
                className="flex-1"
              >
                Annuler
              </Button>
            </div>
          </div>
        )}

        {/* Upload options */}
        {!usingCamera && !loading && !success && (
          <div className="space-y-4">
            {/* Quantité */}
            <div>
              <label className="block text-xs font-medium text-charcoal mb-1.5">
                Quantité de bouteilles
              </label>
              <Input
                type="number"
                min="1"
                max="100"
                value={quantite}
                onChange={(e) => setQuantite(e.target.value)}
                className="border-surface-border"
              />
            </div>

            {/* Camera button */}
            <Button
              onClick={startCamera}
              disabled={cameraLoading}
              className="w-full bg-wine hover:bg-wine-hover text-white disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {cameraLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Activation caméra...
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4 mr-2" />
                  Utiliser la caméra
                </>
              )}
            </Button>

            {/* Upload button */}
            <Button
              onClick={() => fileInputRef.current?.click()}
              variant="outline"
              className="w-full"
            >
              <Upload className="w-4 h-4 mr-2" />
              Sélectionner une image
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileSelect(file);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
