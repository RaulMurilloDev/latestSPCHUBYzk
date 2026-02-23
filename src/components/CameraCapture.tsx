import React, { useRef, useCallback, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Camera, RotateCcw } from 'lucide-react';

interface CameraCaptureProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (imageData: string, position: string) => void;
  position: 'frontal' | 'lateral' | 'trasera' | 'lateral_izquierdo';
  terminalId: number;
}

const positionLabels = {
  frontal: 'Frontal',
  lateral: 'Lateral',
  trasera: 'Trasera',
  lateral_izquierdo: 'Lateral Izquierdo'
};

export default function CameraCapture({ 
  isOpen, 
  onClose, 
  onCapture, 
  position, 
  terminalId 
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'environment' // Use back camera on mobile if available
        } 
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setIsStreaming(true);
      }
    } catch (error) {
      console.error('Error accessing camera:', error);
      alert('No se pudo acceder a la cámara. Asegúrese de que tiene una cámara conectada y que ha dado permisos.');
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const captureImage = useCallback(() => {
    if (videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0);
        const imageData = canvas.toDataURL('image/jpeg', 0.8);
        setCapturedImage(imageData);
      }
    }
  }, []);

  const handleSave = useCallback(() => {
    if (capturedImage) {
      // Generate unique filename
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `terminal_${terminalId}_${position}_${timestamp}.jpg`;
      
      // Store image in memory (browser's IndexedDB or localStorage)
      // For large images, we'll use a simple reference system
      const imageReference = {
        filename,
        position,
        terminalId,
        timestamp,
        dataUrl: capturedImage
      };
      
      // Store in localStorage for now (in production, consider IndexedDB)
      const existingImages = JSON.parse(localStorage.getItem('terminalImages') || '[]');
      existingImages.push(imageReference);
      localStorage.setItem('terminalImages', JSON.stringify(existingImages));
      
      onCapture(filename, position);
      handleClose();
    }
  }, [capturedImage, terminalId, position, onCapture]);

  const handleClose = useCallback(() => {
    stopCamera();
    setCapturedImage(null);
    onClose();
  }, [stopCamera, onClose]);

  const retakePhoto = useCallback(() => {
    setCapturedImage(null);
  }, []);

  React.useEffect(() => {
    if (isOpen && !isStreaming && !capturedImage) {
      startCamera();
    }
    
    return () => {
      if (!isOpen) {
        stopCamera();
      }
    };
  }, [isOpen, isStreaming, capturedImage, startCamera, stopCamera]);

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            Capturar Imagen - {positionLabels[position]}
          </DialogTitle>
          <DialogDescription>
            Tome una foto del terminal desde la posición {positionLabels[position].toLowerCase()}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Card>
            <CardContent className="p-4">
              {!capturedImage ? (
                <div className="relative">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    className="w-full h-auto rounded-lg bg-black"
                    style={{ maxHeight: '400px' }}
                  />
                  {!isStreaming && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 rounded-lg">
                      <Button onClick={startCamera} className="flex items-center gap-2">
                        <Camera className="h-4 w-4" />
                        Iniciar Cámara
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative">
                  <img 
                    src={capturedImage} 
                    alt={`Captura ${positionLabels[position]}`}
                    className="w-full h-auto rounded-lg"
                    style={{ maxHeight: '400px' }}
                  />
                </div>
              )}
              
              <canvas ref={canvasRef} className="hidden" />
            </CardContent>
          </Card>

          <div className="flex justify-between">
            <Button variant="outline" onClick={handleClose}>
              Cancelar
            </Button>
            
            <div className="flex gap-2">
              {capturedImage ? (
                <>
                  <Button variant="outline" onClick={retakePhoto} className="flex items-center gap-2">
                    <RotateCcw className="h-4 w-4" />
                    Repetir
                  </Button>
                  <Button onClick={handleSave}>
                    Guardar Imagen
                  </Button>
                </>
              ) : (
                <Button 
                  onClick={captureImage} 
                  disabled={!isStreaming}
                  className="flex items-center gap-2"
                >
                  <Camera className="h-4 w-4" />
                  Capturar
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}