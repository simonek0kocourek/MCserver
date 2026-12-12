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
  motd?: string;
  hasIcon?: boolean;
  iconUpdatedAt?: number | null;
  software: ServerSoftware;
  mcVersion: string;
  loaderVersion?: string | null;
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
  follows?: number;
  dateModified?: string;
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

export interface LoaderVersionOption {
  version: string;
  label: string;
  stable: boolean;
}

export interface MrpackPreview {
  name: string;
  versionId: string;
  summary: string;
  mcVersion: string;
  software: ServerSoftware;
  loaderVersion: string | null;
  warning: string | null;
  totalFiles: number;
  serverFilesCount: number;
  optionalServerFilesCount: number;
  skippedClientCount: number;
  overrideFilesCount: number;
  serverFiles: {
    path: string;
    fileName: string;
    serverEnv: string;
    clientEnv: string;
    optional: boolean;
    fileSize: number;
  }[];
  skippedClientFiles: {
    path: string;
    fileName: string;
    reason: string;
  }[];
}

export interface MrpackImportResult {
  name: string;
  importedCount: number;
  skippedClientCount: number;
  failedCount: number;
  overridesCount: number;
  skippedClientFiles: {
    path: string;
    fileName: string;
    reason: string;
  }[];
}

export type CrashFixAction =
  | "disable_mod"
  | "delete_mod"
  | "install_mod"
  | "increase_ram"
  | "update_config"
  | "start_server";

export interface CrashAutoFix {
  id: string;
  label: string;
  description: string;
  action: CrashFixAction;
  target: string;
  value?: string;
}

export interface CrashDiagnosis {
  summary: string;
  severity: "critical" | "warning" | "info";
  cause: string;
  steps: string[];
  autoFixes: CrashAutoFix[];
}
