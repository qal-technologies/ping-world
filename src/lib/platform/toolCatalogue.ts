import {
  AudioLines, Bell, Brain, Calculator, Compass, FileText, Globe, Image as ImageIcon,
  Link2, Lock, Mail, MessageCircle, Palette, PenTool, QrCode, Trophy, Type, Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { tools as catalogue } from "../../../../packages/catalogue/src";

const iconMap: Record<string, LucideIcon> = {
  "audio-lines": AudioLines,
  bell: Bell,
  brain: Brain,
  calculator: Calculator,
  compass: Compass,
  "file-text": FileText,
  globe: Globe,
  image: ImageIcon,
  link: Link2,
  lock: Lock,
  mail: Mail,
  "message-circle": MessageCircle,
  palette: Palette,
  "pen-tool": PenTool,
  "qr-code": QrCode,
  trophy: Trophy,
  type: Type,
  zap: Zap,
};

/** Web-only compatibility adapter. The shared catalogue remains serializable. */
export const webTools = catalogue.map((tool) => ({
  ...tool,
  icon: iconMap[tool.icon] ?? FileText,
  color: tool.accent,
  version: { v: tool.version.value, s: tool.version.status },
}));
