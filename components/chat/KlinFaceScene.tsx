"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Camera, CameraOff } from "lucide-react";
import { ArtistRobot, FlyingRobotDog, type KlinieMood } from "./ChatCreation";
import { playKlinSound } from "@/lib/klin-companion-audio";

export default function KlinFaceScene({ mood, mouth }: { mood: KlinieMood; mouth: RefObject<HTMLDivElement | null> }) {
  const [dog, setDog] = useState("dogsit");
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const cameraRef = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const generation = useRef(0);

  function stopCamera() {
    generation.current++;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (cameraRef.current) cameraRef.current.srcObject = null;
  }

  useEffect(() => {
    function hide() {
      if (!document.hidden) return;
      stopCamera();
      setCamera(false);
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stopCamera();
    };
  }, []);

  async function toggleCamera() {
    setCameraError("");
    if (camera) { stopCamera(); setCamera(false); return; }
    const epoch = ++generation.current;
    setCamera(true);
    try {
      const incoming = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 } },
      });
      if (epoch !== generation.current || !cameraRef.current || document.hidden) {
        incoming.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = incoming;
      cameraRef.current.srcObject = incoming;
      await cameraRef.current.play();
    } catch {
      if (epoch !== generation.current) return;
      stopCamera();
      setCamera(false);
      setCameraError("Camera unavailable. You can continue with the camera off.");
    }
  }

  return <div className="klin-face-scene">
    <div className="klin-face-stage" data-dog={dog} aria-hidden="true">
      <div className="klin-face-robot" ref={mouth}>
        <ArtistRobot companion mood={mood === "idle" && dog === "dogplay" ? "joy" : mood} />
      </div>
      <div className="klin-face-dog"><FlyingRobotDog motion={dog} /></div>
      <video className="klin-face-camera" ref={cameraRef} muted playsInline autoPlay hidden={!camera} />
    </div>
    <div className="klin-face-actions" aria-label="Face Call scene controls">
      {([
        ["dogwalk", "Walk", "step"],
        ["dogplay", "Play", "bark"],
        ["dogsit", "Sit", "beep"],
      ] as const).map(([mode, label, sound]) => <button type="button" key={mode} aria-pressed={dog === mode}
        onClick={() => { setDog(mode); playKlinSound(sound); }}>{label}</button>)}
      <button type="button" onClick={() => void toggleCamera()} aria-pressed={camera}>
        {camera ? <CameraOff size={16} /> : <Camera size={16} />}
        {camera ? "Turn camera off" : "Local camera"}
      </button>
    </div>
    {cameraError && <p role="status">{cameraError}</p>}
  </div>;
}
