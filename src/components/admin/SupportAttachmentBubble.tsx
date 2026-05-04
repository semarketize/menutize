import { FileText, Download } from "lucide-react";

interface Props {
  url: string;
  type?: string | null;
  name?: string | null;
  size?: number | null;
}

function formatSize(bytes?: number | null) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function SupportAttachmentBubble({ url, type, name, size }: Props) {
  const isImage = type?.startsWith("image/");
  if (isImage) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block">
        <img
          src={url}
          alt={name || "anexo"}
          loading="lazy"
          className="max-w-[240px] max-h-[240px] rounded-lg object-cover border"
        />
      </a>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 rounded-lg border bg-background/80 px-3 py-2 text-foreground hover:bg-accent transition-colors max-w-[260px]"
    >
      <FileText className="h-5 w-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium truncate">{name || "Arquivo"}</p>
        <p className="text-[10px] text-muted-foreground">{formatSize(size)}</p>
      </div>
      <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
    </a>
  );
}