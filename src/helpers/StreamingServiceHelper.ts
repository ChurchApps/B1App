import type { StreamConfigInterface, StreamingServiceExtendedInterface } from "./interfaces";

function seconds(value: string) {
  if (typeof value !== "string") return 0;
  const [minutes, rest] = value.split(":");
  return parseInt(minutes) * 60 + (parseInt(rest) || 0) || 0;
}

function shift(date: Date, offset: number) {
  const shifted = new Date(date);
  shifted.setSeconds(shifted.getSeconds() + offset);
  return shifted;
}

export function updateServiceTimes(config: StreamConfigInterface) {
  for (const service of config.services || []) {
    service.localCountdownTime = new Date(service.serviceTime);
    service.localStartTime = shift(service.localCountdownTime, -seconds(service.earlyStart));
    service.localEndTime = shift(service.localStartTime, service.sermon?.duration || 5400);
    service.localChatStart = shift(service.localStartTime, -seconds(service.chatBefore));
    service.localChatEnd = shift(service.localEndTime, seconds(service.chatAfter));
  }
}

export interface StreamTiming {
  currentService: StreamingServiceExtendedInterface | null;
  chatOpen: boolean;
  phase: "offline" | "countdown" | "playing" | "ended";
  showPlayer: boolean;
}

export function streamAt(services: StreamingServiceExtendedInterface[], now: Date): StreamTiming {
  let currentService: StreamingServiceExtendedInterface | null = null;
  for (const service of services) {
    if (service.localEndTime && service.localChatEnd && now <= service.localChatEnd) {
      if (!currentService?.localEndTime || service.localEndTime < currentService.localEndTime) currentService = service;
    }
  }
  if (!currentService?.localEndTime) return { currentService: null, chatOpen: false, phase: "offline", showPlayer: false };
  const { localChatStart, localCountdownTime, localStartTime, localEndTime } = currentService;
  const chatOpen = !!localChatStart && now >= localChatStart;
  const showPlayer = !localCountdownTime || localCountdownTime.getTime() - now.getTime() <= 3600000;
  const phase = now > localEndTime ? "ended" : localStartTime && now <= localStartTime ? "countdown" : "playing";
  return { currentService, chatOpen, phase, showPlayer };
}
