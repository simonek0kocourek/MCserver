export type ServerSoftware = "vanilla" | "paper" | "fabric" | "neoforge";

export type ServerStatus =
  | "installing"
  | "starting"
  | "running"
  | "stopping"
  | "stopped"
  | "crashed";

export interface McServer {
  id: string;
  name: string;
  software: ServerSoftware;
  mcVersion: string;
  buildInfo: string;
  neoforgeVersion?: string | null;
  ramMb: number;
  port: number;
  address: string;
  status: ServerStatus;
  pid: number | null;
  startedAt: string | null;
  createdAt: string;
  players: string[];
  playerCount: number;
  installError: string | null;
}

export interface SystemTelemetry {
  hostname: string;
  arch: string;
  platform: string;
  uptimeSeconds: number;
  cpu: {
    cores: number;
    usagePercent: number;
    loadAvg: number[];
  };
  memory: {
    totalRamMb: number;
    usedHostRamMb: number;
    availableHostRamMb: number;
    reservedRamMb: number;
    maxAllocatableRamMb: number;
    activeAllocatedRamMb: number;
    configuredAllocatedRamMb: number;
    remainingAllocatableRamMb: number;
  };
  disk: {
    totalGb: number;
    usedGb: number;
    freeGb: number;
    usedPercent: number;
  };
}

export interface OverviewResponse {
  system: SystemTelemetry;
  servers: McServer[];
}

export interface ConsoleLogEntry {
  timestamp: string;
  line: string;
}

export interface ModrinthHit {
  projectId: string;
  slug: string;
  title: string;
  description: string;
  author: string;
  downloads: number;
  iconUrl: string | null;
  categories: string[];
  installed: boolean;
}

export interface InstalledModItem {
  fileName: string;
  enabled: boolean;
  sizeBytes: number;
  modifiedAt: string;
  projectId: string | null;
  title: string;
  versionNumber: string | null;
  iconUrl: string | null;
  isDependency: boolean;
}

export interface WhitelistEntry {
  uuid: string;
  name: string;
}
