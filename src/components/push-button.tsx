"use client";

import { useSyncExternalStore, useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";

type Support = "server" | "none" | "install" | "ready";

const support = (): Support => {
  if ("PushManager" in window && "serviceWorker" in navigator) return "ready";
  // Sur iPhone, les notifications n'existent qu'une fois le site ajouté à l'écran d'accueil.
  return /iPhone|iPad/.test(navigator.userAgent) ? "install" : "none";
};

const toBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

export function PushButton({ token, label }: { token?: string; label: string }) {
  const state = useSyncExternalStore(() => () => {}, support, (): Support => "server");
  const [status, setStatus] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  if (state === "server" || state === "none") return null;
  if (state === "install") return <p className="text-[15px] text-muted-foreground">Pour recevoir des notifications sur iPhone : touchez Partager, puis « Sur l&apos;écran d&apos;accueil », et ouvrez le site depuis son icône.</p>;
  if (status === "done") return <p role="status" className="flex items-center gap-2 font-medium text-success"><BellRing className="size-5" /> Notifications activées sur cet appareil</p>;

  const enable = async () => {
    setStatus("busy");
    try {
      const { publicKey } = await (await fetch("/api/push")).json();
      if (!publicKey) throw new Error("Les notifications ne sont pas encore configurées sur la boutique.");
      if ((await Notification.requestPermission()) !== "granted") throw new Error("Les notifications sont bloquées pour ce site dans votre navigateur.");
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
      const { endpoint, keys } = subscription.toJSON();
      const response = await fetch("/api/push", { method: "POST", body: JSON.stringify({ endpoint, ...keys, token }) });
      if (!response.ok) throw new Error("L'activation a échoué. Réessayez.");
      setStatus("done");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "L'activation a échoué. Réessayez.");
      setStatus("error");
    }
  };
  return (
    <div>
      <Button type="button" variant="outline" onClick={enable} disabled={status === "busy"}><BellRing /> {status === "busy" ? "Activation…" : label}</Button>
      {status === "error" && <p role="alert" className="mt-2 text-[15px] text-destructive">{message}</p>}
    </div>
  );
}
