import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film,
  FolderOpen,
  GripVertical,
  Image as ImageIcon,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Square,
  Star,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import {
  batchReorderProductMediaAdmin,
  deleteMediaLibraryItemsAdmin,
  deleteProductMediaAdmin,
  isVideoMediaType,
  makeSafeId,
  saveMediaLibraryItemAdmin,
  saveProductMediaAdmin,
  setFeaturedProductMediaAdmin,
  setMainProductMediaAdmin,
} from '../lib/firestoreStore.ts';
import type {
  MediaImageVariants,
  MediaLibraryItem,
  Product,
  ProductMedia,
  ProductMediaType,
  StoreSettings,
} from '../types.ts';
import { extractVimeoId, extractYouTubeId } from './ProductMediaGallery.tsx';

interface UploadedImageResult {
  originalName: string;
  mimeType: string;
  fileUrl: string;
  thumbnailUrl: string;
  fileSize: number;
  width?: number;
  height?: number;
  variants: MediaImageVariants;
}

interface UploadedVideoResult {
  jobId: string;
  status: 'ready' | 'processing' | 'failed';
  fileUrl: string;
  thumbnailUrl: string;
  fileSize: number;
  duration?: number;
  width?: number;
  height?: number;
}

interface MediaJobStatus {
  jobId: string;
  status: 'ready' | 'processing' | 'failed';
  fileUrl: string;
  compressedUrl?: string;
  compressedSize?: number;
  hlsUrl?: string;
  thumbnailUrl: string;
  duration?: number;
  width?: number;
  height?: number;
  error?: string;
}

interface StorageStats {
  totalBytes: number;
  totalFiles: number;
  breakdown: {
    images: { bytes: number; count: number };
    videos: { bytes: number; count: number };
    reviews: { bytes: number; count: number };
  };
  storageDriver: string;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function timestampToMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    return new Date(ts).getTime() || 0;
  }
  return 0;
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const IMAGE_CATEGORY_OPTIONS: Array<{ value: ProductMediaType; label: string }> = [
  { value: 'image', label: 'Product Image' },
  { value: 'lifestyle', label: 'Lifestyle Photo' },
  { value: 'packaging', label: 'Packaging Photo' },
  { value: 'detail', label: 'Detail / Close-Up' },
  { value: 'size_comparison', label: 'Size Comparison' },
];

const VIDEO_CATEGORY_OPTIONS: Array<{ value: ProductMediaType; label: string }> = [
  { value: 'video', label: 'Product Video (MP4)' },
  { value: 'usage_video', label: 'Product Usage Video' },
  { value: 'youtube', label: 'YouTube Video' },
  { value: 'vimeo', label: 'Vimeo Video' },
];

/* ============================================================================
 * 1. PRODUCT MEDIA MANAGER TAB (Products -> Add/Edit Product -> Media Gallery)
 * ============================================================================ */

interface ProductMediaManagerTabProps {
  productId: string;
  productName: string;
  productMedia: ProductMedia[];
  mediaLibrary: MediaLibraryItem[];
  mediaSettings: {
    maxVideoSizeMb: number;
    autoCompressVideo: boolean;
    generateHls: boolean;
  };
  onPrimaryImageSync?: (mainUrl: string) => void;
}

export const ProductMediaManagerTab: React.FC<ProductMediaManagerTabProps> = ({
  productId,
  productName,
  productMedia,
  mediaLibrary,
  mediaSettings,
  onPrimaryImageSync,
}) => {
  const sortedMedia = useMemo(
    () => [...productMedia].sort((a, b) => a.display_order - b.display_order),
    [productMedia]
  );

  const [uploadImageType, setUploadImageType] = useState<ProductMediaType>('image');
  const [uploadVideoType, setUploadVideoType] = useState<'video' | 'usage_video'>('video');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState('');
  const [uploadError, setUploadError] = useState('');

  // External Video URL Form (YouTube / Vimeo)
  const [extVideoProvider, setExtVideoProvider] = useState<'youtube' | 'vimeo'>('youtube');
  const [extVideoUrl, setExtVideoUrl] = useState('');
  const [extVideoTitle, setExtVideoTitle] = useState('');

  // Library Picker Modal
  const [libraryPickerOpen, setLibraryPickerOpen] = useState(false);
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'image' | 'video'>('all');

  // Preview Modal & Inline Edit Modal
  const [previewItem, setPreviewItem] = useState<ProductMedia | null>(null);
  const [editingItem, setEditingItem] = useState<ProductMedia | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAlt, setEditAlt] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editType, setEditType] = useState<ProductMediaType>('image');
  const [editOrder, setEditOrder] = useState(0);
  const [variantsModalItem, setVariantsModalItem] = useState<ProductMedia | null>(null);

  // Drag-and-drop reorder state
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Replace file / change poster refs
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetRef = useRef<ProductMedia | null>(null);
  const posterInputRef = useRef<HTMLInputElement | null>(null);
  const posterTargetRef = useRef<ProductMedia | null>(null);

  // Active background FFmpeg jobs polling
  const [activeJobs, setActiveJobs] = useState<Record<string, { media: ProductMedia; jobId: string }>>({});

  useEffect(() => {
    const jobEntries = Object.entries(activeJobs);
    if (jobEntries.length === 0) return;
    const timer = window.setInterval(async () => {
      try {
        const headers = await getAdminAuthHeaders();
        for (const [mediaId, entry] of jobEntries) {
          const resp = await fetch(`/api/media/jobs/${encodeURIComponent(entry.jobId)}`, { headers });
          if (!resp.ok) continue;
          const job = (await resp.json()) as MediaJobStatus;
          if (job.status === 'ready' || job.status === 'failed') {
            setActiveJobs((prev) => {
              const next = { ...prev };
              delete next[mediaId];
              return next;
            });
            await saveProductMediaAdmin(
              {
                ...entry.media,
                file_url: job.compressedUrl || entry.media.file_url,
                file_size: job.compressedSize || entry.media.file_size,
                hls_url: job.hlsUrl || entry.media.hls_url,
                processing_status: job.status,
              },
              false
            );
            setUploadNotice(
              job.status === 'ready'
                ? 'Background video compression & optimization completed.'
                : `Video transcoding note: ${job.error || 'Using original uploaded video'}`
            );
          }
        }
      } catch {
        // Non-blocking poll retry
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activeJobs]);

  const handleUploadImages = async (files: FileList | File[]) => {
    const fileArr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (fileArr.length === 0) {
      setUploadError('Please select valid image files (JPG, PNG, WebP, or AVIF).');
      return;
    }
    setUploading(true);
    setUploadError('');
    setUploadNotice('');
    try {
      const formData = new FormData();
      fileArr.slice(0, 12).forEach((f) => formData.append('images', f));
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/media/upload-images', {
        method: 'POST',
        headers,
        body: formData,
      });
      const data = (await resp.json()) as { items?: UploadedImageResult[]; error?: string };
      if (!resp.ok || !data.items) {
        throw new Error(data.error || 'Failed to process uploaded images.');
      }

      const hasMain = sortedMedia.some((m) => !isVideoMediaType(m.media_type) && m.is_main);
      const baseOrder = sortedMedia.length;
      const uploader = auth.currentUser?.email || 'Admin';

      for (let idx = 0; idx < data.items.length; idx++) {
        const up = data.items[idx];
        const libId = makeSafeId('lib');
        await saveMediaLibraryItemAdmin({
          id: libId,
          file_name: up.originalName.slice(0, 240),
          file_type: 'image',
          mime_type: up.mimeType,
          file_url: up.fileUrl,
          thumbnail_url: up.thumbnailUrl,
          variants: up.variants,
          file_size: up.fileSize,
          width: up.width,
          height: up.height,
          uploaded_by: uploader,
          product_ids: [productId],
        });

        const mediaId = makeSafeId('pm');
        const isFirstMain = !hasMain && idx === 0;
        await saveProductMediaAdmin(
          {
            id: mediaId,
            product_id: productId,
            media_type: uploadImageType,
            file_url: up.fileUrl,
            thumbnail_url: up.thumbnailUrl,
            variants: up.variants,
            title: up.originalName.replace(/\.[^.]+$/, '').slice(0, 180),
            alt_text: `${productName} - ${up.originalName.replace(/\.[^.]+$/, '')}`.slice(0, 240),
            file_size: up.fileSize,
            width: up.width,
            height: up.height,
            display_order: baseOrder + idx,
            is_featured: isFirstMain,
            is_main: isFirstMain,
            processing_status: 'ready',
          },
          true
        );

        if (isFirstMain && onPrimaryImageSync) {
          onPrimaryImageSync(up.fileUrl);
        }
      }
      setUploadNotice(
        `Uploaded & optimized ${data.items.length} image(s) into WebP + AVIF responsive variants.`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadVideo = async (file: File) => {
    setUploading(true);
    setUploadError('');
    setUploadNotice('');
    try {
      const formData = new FormData();
      formData.append('video', file);
      formData.append('maxSizeMb', String(mediaSettings.maxVideoSizeMb || 50));
      formData.append('compress', String(mediaSettings.autoCompressVideo));
      formData.append('generateHls', String(mediaSettings.generateHls));
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/media/upload-video', {
        method: 'POST',
        headers,
        body: formData,
      });
      const data = (await resp.json()) as UploadedVideoResult & { error?: string };
      if (!resp.ok || !data.fileUrl) {
        throw new Error(data.error || 'Video upload failed.');
      }

      const uploader = auth.currentUser?.email || 'Admin';
      const libId = makeSafeId('lib');
      await saveMediaLibraryItemAdmin({
        id: libId,
        file_name: file.name.slice(0, 240),
        file_type: 'video',
        mime_type: file.type || 'video/mp4',
        file_url: data.fileUrl,
        thumbnail_url: data.thumbnailUrl,
        file_size: data.fileSize,
        width: data.width,
        height: data.height,
        duration: data.duration,
        uploaded_by: uploader,
        product_ids: [productId],
      });

      const hasFeaturedVideo = sortedMedia.some((m) => isVideoMediaType(m.media_type) && m.is_featured);
      const mediaItem: Omit<ProductMedia, 'created_at' | 'updated_at'> = {
        id: makeSafeId('pm'),
        product_id: productId,
        media_type: uploadVideoType,
        file_url: data.fileUrl,
        thumbnail_url: data.thumbnailUrl,
        title: file.name.replace(/\.[^.]+$/, '').slice(0, 180),
        alt_text: `${productName} product video`.slice(0, 240),
        file_size: data.fileSize,
        width: data.width,
        height: data.height,
        duration: data.duration,
        display_order: sortedMedia.length,
        is_featured: !hasFeaturedVideo,
        processing_status: data.status,
        job_id: data.jobId,
      };
      await saveProductMediaAdmin(mediaItem, true);

      if (data.status === 'processing' && data.jobId) {
        setActiveJobs((prev) => ({
          ...prev,
          [mediaItem.id]: { media: mediaItem as ProductMedia, jobId: data.jobId },
        }));
      }
      setUploadNotice(
        data.status === 'processing'
          ? 'Video uploaded! Poster extracted and background FFmpeg compression running...'
          : 'Video uploaded & poster thumbnail generated.'
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddExternalVideo = async () => {
    const rawUrl = extVideoUrl.trim();
    if (!rawUrl) return;
    setUploadError('');
    setUploadNotice('');

    let thumbUrl = '';
    if (extVideoProvider === 'youtube') {
      const ytId = extractYouTubeId(rawUrl);
      if (!ytId) {
        setUploadError('Please enter a valid YouTube watch, share, or embed URL.');
        return;
      }
      thumbUrl = `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
    } else {
      const vimId = extractVimeoId(rawUrl);
      if (!vimId) {
        setUploadError('Please enter a valid Vimeo video URL (e.g. https://vimeo.com/123456789).');
        return;
      }
    }

    const hasFeaturedVideo = sortedMedia.some((m) => isVideoMediaType(m.media_type) && m.is_featured);
    await saveProductMediaAdmin(
      {
        id: makeSafeId('pm'),
        product_id: productId,
        media_type: extVideoProvider,
        file_url: rawUrl.slice(0, 800),
        ...(thumbUrl ? { thumbnail_url: thumbUrl } : {}),
        title: (extVideoTitle.trim() || `${productName} Video`).slice(0, 180),
        alt_text: `${productName} external video`.slice(0, 240),
        file_size: 0,
        display_order: sortedMedia.length,
        is_featured: !hasFeaturedVideo,
        processing_status: 'ready',
      },
      true
    );
    setExtVideoUrl('');
    setExtVideoTitle('');
    setUploadNotice(`Added ${extVideoProvider === 'youtube' ? 'YouTube' : 'Vimeo'} video to gallery.`);
  };

  const handleAttachFromLibrary = async (lib: MediaLibraryItem) => {
    const isVid = lib.file_type === 'video';
    const hasMainImg = sortedMedia.some((m) => !isVideoMediaType(m.media_type) && m.is_main);
    const mediaId = makeSafeId('pm');
    await saveProductMediaAdmin(
      {
        id: mediaId,
        product_id: productId,
        media_type: isVid ? 'video' : 'image',
        file_url: lib.file_url,
        ...(lib.thumbnail_url ? { thumbnail_url: lib.thumbnail_url } : {}),
        ...(lib.variants ? { variants: lib.variants } : {}),
        title: lib.file_name.replace(/\.[^.]+$/, '').slice(0, 180),
        alt_text: `${productName} media`.slice(0, 240),
        file_size: lib.file_size,
        ...(lib.width ? { width: lib.width } : {}),
        ...(lib.height ? { height: lib.height } : {}),
        ...(lib.duration ? { duration: lib.duration } : {}),
        display_order: sortedMedia.length,
        is_featured: false,
        ...(!isVid ? { is_main: !hasMainImg } : {}),
        processing_status: 'ready',
      },
      true
    );
    if (!isVid && !hasMainImg && onPrimaryImageSync) {
      onPrimaryImageSync(lib.file_url);
    }
    setLibraryPickerOpen(false);
    setUploadNotice(`Attached "${lib.file_name}" from Media Library.`);
  };

  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = replaceTargetRef.current;
    e.target.value = '';
    if (!file || !target) return;
    setUploading(true);
    setUploadError('');
    try {
      const headers = await getAdminAuthHeaders();
      if (isVideoMediaType(target.media_type)) {
        const fd = new FormData();
        fd.append('video', file);
        fd.append('maxSizeMb', String(mediaSettings.maxVideoSizeMb || 50));
        fd.append('compress', String(mediaSettings.autoCompressVideo));
        fd.append('generateHls', String(mediaSettings.generateHls));
        const resp = await fetch('/api/media/upload-video', { method: 'POST', headers, body: fd });
        const data = (await resp.json()) as UploadedVideoResult & { error?: string };
        if (!resp.ok || !data.fileUrl) throw new Error(data.error || 'Replace video failed.');
        await saveProductMediaAdmin(
          {
            ...target,
            file_url: data.fileUrl,
            thumbnail_url: data.thumbnailUrl,
            file_size: data.fileSize,
            duration: data.duration,
            width: data.width,
            height: data.height,
            processing_status: data.status,
            job_id: data.jobId,
          },
          false
        );
      } else {
        const fd = new FormData();
        fd.append('images', file);
        const resp = await fetch('/api/media/upload-images', { method: 'POST', headers, body: fd });
        const data = (await resp.json()) as { items?: UploadedImageResult[]; error?: string };
        const up = data.items?.[0];
        if (!resp.ok || !up) throw new Error(data.error || 'Replace image failed.');
        await saveProductMediaAdmin(
          {
            ...target,
            file_url: up.fileUrl,
            thumbnail_url: up.thumbnailUrl,
            variants: up.variants,
            file_size: up.fileSize,
            width: up.width,
            height: up.height,
          },
          false
        );
        if (target.is_main && onPrimaryImageSync) {
          onPrimaryImageSync(up.fileUrl);
        }
      }
      setUploadNotice('Media file replaced & re-optimized.');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Replace failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleChangeVideoPoster = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = posterTargetRef.current;
    e.target.value = '';
    if (!file || !target) return;
    setUploading(true);
    setUploadError('');
    try {
      const headers = await getAdminAuthHeaders();
      const fd = new FormData();
      fd.append('images', file);
      const resp = await fetch('/api/media/upload-images', { method: 'POST', headers, body: fd });
      const data = (await resp.json()) as { items?: UploadedImageResult[]; error?: string };
      const up = data.items?.[0];
      if (!resp.ok || !up) throw new Error(data.error || 'Thumbnail upload failed.');
      await saveProductMediaAdmin(
        {
          ...target,
          thumbnail_url: up.thumbnailUrl || up.fileUrl,
        },
        false
      );
      setUploadNotice('Video poster thumbnail updated.');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Thumbnail update failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleMoveItem = async (idx: number, delta: number) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= sortedMedia.length) return;
    const next = [...sortedMedia];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    await batchReorderProductMediaAdmin(productId, next);
  };

  const handleDropReorder = async (targetId: string) => {
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null);
      return;
    }
    const fromIdx = sortedMedia.findIndex((m) => m.id === draggingId);
    const toIdx = sortedMedia.findIndex((m) => m.id === targetId);
    setDraggingId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...sortedMedia];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    await batchReorderProductMediaAdmin(productId, next);
  };

  const openEditModal = (item: ProductMedia) => {
    setEditingItem(item);
    setEditTitle(item.title || '');
    setEditAlt(item.alt_text || '');
    setEditDesc(item.description || '');
    setEditType(item.media_type);
    setEditOrder(item.display_order);
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    await saveProductMediaAdmin(
      {
        ...editingItem,
        title: editTitle.trim().slice(0, 180) || undefined,
        alt_text: editAlt.trim().slice(0, 240) || undefined,
        description: editDesc.trim().slice(0, 600) || undefined,
        media_type: editType,
        display_order: Math.max(0, Number(editOrder) || 0),
      },
      false
    );
    setEditingItem(null);
    setUploadNotice('Media metadata updated.');
  };

  const handleDuplicateItem = async (item: ProductMedia) => {
    const copy: Omit<ProductMedia, 'created_at' | 'updated_at'> = {
      ...item,
      id: makeSafeId('pm'),
      title: item.title ? `${item.title} (Copy)`.slice(0, 180) : 'Copy',
      display_order: sortedMedia.length,
      is_main: false,
      is_featured: false,
    };
    await saveProductMediaAdmin(copy, true);
    setUploadNotice('Media item duplicated.');
  };

  const imagesCount = sortedMedia.filter((m) => !isVideoMediaType(m.media_type)).length;
  const videosCount = sortedMedia.filter((m) => isVideoMediaType(m.media_type)).length;

  return (
    <div className="space-y-5">
      {/* Hidden inputs for replace / poster change */}
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime"
        onChange={handleReplaceFile}
        className="hidden"
      />
      <input
        ref={posterInputRef}
        type="file"
        accept="image/*"
        onChange={handleChangeVideoPoster}
        className="hidden"
      />

      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F7F8F5] border border-[#E4E6DF] rounded-xl p-4">
        <div className="text-xs space-y-0.5">
          <p className="font-semibold text-stone-900">
            Product Media Gallery ({imagesCount} Images · {videosCount} Videos)
          </p>
          <p className="text-stone-500">
            Images are automatically converted to WebP &amp; AVIF across 6 responsive sizes. Videos never autoplay with sound.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLibraryPickerOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] bg-white text-xs font-semibold text-stone-800 hover:bg-stone-50"
        >
          <FolderOpen className="h-3.5 w-3.5 text-[var(--ku-primary)]" />
          Pick from Media Library ({mediaLibrary.length})
        </button>
      </div>

      {/* Uploaders Row: Drag-Drop Images + Video Upload & YouTube/Vimeo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Image Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files.length > 0) {
              void handleUploadImages(e.dataTransfer.files);
            }
          }}
          className={`rounded-xl border-2 border-dashed p-5 transition-colors space-y-3 ${
            dragActive ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)]' : 'border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] bg-white'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
              <ImageIcon className="h-4 w-4 text-[var(--ku-primary)]" />
              Upload Single or Multiple Images
            </span>
            <select
              value={uploadImageType}
              onChange={(e) => setUploadImageType(e.target.value as ProductMediaType)}
              className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-1 text-xs bg-white"
            >
              {IMAGE_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <div className="text-center py-3 space-y-2">
            <Upload className="h-7 w-7 mx-auto text-[var(--ku-primary)]" />
            <p className="text-xs text-stone-600">
              Drag &amp; drop product, lifestyle, packaging, or size comparison photos here
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer hover:opacity-95" style={{ background: 'var(--ku-gradient-primary)' }}>
                <Plus className="h-3.5 w-3.5" />
                Select Images
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files) void handleUploadImages(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Video Upload & External URL Box */}
        <div className="rounded-xl border border-[#E4E6DF] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
              <Film className="h-4 w-4 text-[var(--ku-primary)]" />
              Product Video &amp; Usage Clips
            </span>
            <select
              value={uploadVideoType}
              onChange={(e) => setUploadVideoType(e.target.value as 'video' | 'usage_video')}
              className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-1 text-xs bg-white"
            >
              <option value="video">Product Video</option>
              <option value="usage_video">Usage Video</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-stone-50 border border-[#E4E6DF]">
            <div className="text-[11px] text-stone-600">
              <p className="font-semibold text-stone-800">Upload MP4 / WebM / MOV</p>
              <p>
                Max {mediaSettings.maxVideoSizeMb}MB · {mediaSettings.autoCompressVideo ? 'FFmpeg H.264 Auto-Compress' : 'Original'}
                {mediaSettings.generateHls ? ' + HLS' : ''}
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold cursor-pointer hover:opacity-95" style={{ background: 'var(--ku-gradient-primary)' }}>
              <Video className="h-3.5 w-3.5" />
              Upload Video
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadVideo(f);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-2 pt-1 border-t border-[#EBEDE7]">
            <p className="text-[11px] font-semibold text-stone-700">Or Add YouTube / Vimeo URL</p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <select
                value={extVideoProvider}
                onChange={(e) => setExtVideoProvider(e.target.value as 'youtube' | 'vimeo')}
                className="sm:col-span-3 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2 py-1.5 text-xs bg-white"
              >
                <option value="youtube">YouTube</option>
                <option value="vimeo">Vimeo</option>
              </select>
              <input
                type="url"
                value={extVideoUrl}
                onChange={(e) => setExtVideoUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=... or https://vimeo.com/..."
                className="sm:col-span-6 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleAddExternalVideo()}
                className="sm:col-span-3 rounded-lg border border-[var(--ku-primary)] text-[var(--ku-primary)] font-semibold text-xs py-1.5 hover:bg-[var(--ku-primary-soft)]"
              >
                + Add URL
              </button>
            </div>
            <input
              type="text"
              value={extVideoTitle}
              onChange={(e) => setExtVideoTitle(e.target.value)}
              placeholder="Optional video title (e.g., How We Harvest Pure Sundarban Honey)"
              className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Status & Feedback */}
      {uploading && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-xs text-[var(--ku-primary)] font-medium">
          <Loader2 className="h-4 w-4 animate-spin" />
          Processing &amp; optimizing media on server...
        </div>
      )}
      {uploadNotice && (
        <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-xs text-[var(--ku-primary)] font-medium">
          <span>{uploadNotice}</span>
          <button type="button" onClick={() => setUploadNotice('')} className="text-stone-500 hover:text-stone-900">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {uploadError && (
        <div className="flex items-center justify-between p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          <span>{uploadError}</span>
          <button type="button" onClick={() => setUploadError('')} className="text-rose-500">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Gallery Items List (Drag & Drop Reorder + Controls) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-stone-800">
            Gallery Order &amp; Controls (Drag rows or use arrows to reorder)
          </p>
          <span className="text-[11px] text-stone-500">
            Main image automatically becomes primary product card thumbnail
          </span>
        </div>

        {sortedMedia.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] p-8 text-center text-xs text-stone-500 bg-white">
            No dedicated media assets linked to this product yet. Upload images/videos above or pick from your Media Library.
          </div>
        ) : (
          <div className="space-y-2">
            {sortedMedia.map((item, idx) => {
              const isVid = isVideoMediaType(item.media_type);
              const thumbSrc = item.thumbnail_url || item.variants?.thumbnail || item.file_url;
              const isJobRunning = Boolean(activeJobs[item.id]) || item.processing_status === 'processing';

              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDraggingId(item.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => void handleDropReorder(item.id)}
                  className={`bg-white border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3 transition-colors ${
                    draggingId === item.id ? 'border-[var(--ku-primary)] opacity-70' : 'border-[#E4E6DF]'
                  }`}
                >
                  {/* Drag Handle + Position + Preview Thumbnail */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="cursor-grab text-stone-400 hover:text-stone-700" title="Drag to reorder">
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <span className="w-6 text-center font-mono text-[11px] font-bold text-stone-500">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="relative h-16 w-16 rounded-lg overflow-hidden border border-[#E4E6DF] bg-stone-100 shrink-0 group"
                    >
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={item.alt_text || item.title || 'Media preview'}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-stone-400">
                          <Film className="h-6 w-6" />
                        </div>
                      )}
                      <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 flex items-center justify-center transition-colors">
                        <Eye className="h-4 w-4 text-white opacity-0 group-hover:opacity-100" />
                      </span>
                    </button>
                  </div>

                  {/* Metadata Summary */}
                  <div className="flex-1 min-w-0 space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-stone-900 truncate max-w-[220px]">
                        {item.title || (isVid ? 'Product Video' : 'Product Image')}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-medium uppercase text-[10px]">
                        {item.media_type.replace('_', ' ')}
                      </span>
                      {item.is_main && !isVid && (
                        <span className="px-2 py-0.5 rounded bg-[var(--ku-primary)] text-white font-semibold text-[10px]">
                          Main Image
                        </span>
                      )}
                      {item.is_featured && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-[10px]">
                          Featured
                        </span>
                      )}
                      {isJobRunning && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-semibold text-[10px]">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Optimizing
                        </span>
                      )}
                      {item.hls_url && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--ku-primary-soft)] text-[var(--ku-primary)] font-mono text-[10px]">
                          HLS
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-500 truncate">
                      {item.alt_text || item.file_url}
                    </p>
                    <p className="text-[10px] font-mono text-stone-400">
                      {item.file_size > 0 ? formatBytes(item.file_size) : 'External Stream'}
                      {item.width && item.height ? ` · ${item.width}×${item.height}px` : ''}
                      {item.duration ? ` · ${item.duration}s` : ''}
                      {item.variants?.avifUrl ? ' · WebP + AVIF Ready' : ''}
                    </p>
                  </div>

                  {/* Per-item Action Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveItem(idx, -1)}
                      className="p-1.5 rounded border border-[#E4E6DF] text-stone-600 hover:bg-stone-50 disabled:opacity-30"
                      title="Move Up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sortedMedia.length - 1}
                      onClick={() => void handleMoveItem(idx, 1)}
                      className="p-1.5 rounded border border-[#E4E6DF] text-stone-600 hover:bg-stone-50 disabled:opacity-30"
                      title="Move Down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>

                    {!isVid && (
                      <button
                        type="button"
                        onClick={async () => {
                          await setMainProductMediaAdmin(productId, item.id, sortedMedia);
                          if (onPrimaryImageSync) onPrimaryImageSync(item.file_url);
                        }}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold border ${
                          item.is_main
                            ? 'bg-[var(--ku-primary)] text-white border-[var(--ku-primary)]'
                            : 'border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        {item.is_main ? 'Main' : 'Set Main'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void setFeaturedProductMediaAdmin(productId, item.id, sortedMedia)}
                      className={`px-2 py-1 rounded text-[11px] font-semibold border inline-flex items-center gap-1 ${
                        item.is_featured
                          ? 'bg-amber-50 border-amber-300 text-amber-800'
                          : 'border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-stone-600 hover:bg-stone-50'
                      }`}
                      title="Set as Featured"
                    >
                      <Star className={`h-3 w-3 ${item.is_featured ? 'fill-amber-500 text-amber-500' : ''}`} />
                      Featured
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="px-2.5 py-1 rounded border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      Edit Info
                    </button>

                    {isVid ? (
                      <button
                        type="button"
                        onClick={() => {
                          posterTargetRef.current = item;
                          posterInputRef.current?.click();
                        }}
                        className="px-2.5 py-1 rounded border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                      >
                        Change Poster
                      </button>
                    ) : (
                      item.variants && (
                        <button
                          type="button"
                          onClick={() => setVariantsModalItem(item)}
                          className="px-2 py-1 rounded border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-[11px] font-medium text-stone-600 hover:bg-stone-50"
                          title="Inspect Responsive Sizes"
                        >
                          Sizes
                        </button>
                      )
                    )}

                    {item.media_type !== 'youtube' && item.media_type !== 'vimeo' && (
                      <button
                        type="button"
                        onClick={() => {
                          replaceTargetRef.current = item;
                          replaceInputRef.current?.click();
                        }}
                        className="p-1.5 rounded border border-[#E4E6DF] text-stone-600 hover:bg-stone-50"
                        title="Replace File"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDuplicateItem(item)}
                      className="p-1.5 rounded border border-[#E4E6DF] text-stone-600 hover:bg-stone-50"
                      title="Duplicate"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void deleteProductMediaAdmin(item)}
                      className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50"
                      title="Delete Media"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Metadata Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMetadata}
            className="w-full max-w-lg bg-white rounded-2xl p-6 space-y-4 shadow-xl border border-[#E4E6DF]"
          >
            <div className="flex items-center justify-between border-b border-[#EBEDE7] pb-3">
              <h3 className="text-sm font-semibold text-stone-900">Edit Media Metadata</h3>
              <button type="button" onClick={() => setEditingItem(null)} className="text-stone-500">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Media Category</label>
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as ProductMediaType)}
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 bg-white"
                >
                  {(isVideoMediaType(editingItem.media_type) ? VIDEO_CATEGORY_OPTIONS : IMAGE_CATEGORY_OPTIONS).map(
                    (opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Title</label>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={180}
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">SEO Alt Text</label>
                <input
                  value={editAlt}
                  onChange={(e) => setEditAlt(e.target.value)}
                  maxLength={240}
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Description / Caption</label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  maxLength={600}
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Display Position (0-based)</label>
                <input
                  type="number"
                  min={0}
                  value={editOrder}
                  onChange={(e) => setEditOrder(Number(e.target.value))}
                  className="w-32 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95" style={{ background: 'var(--ku-gradient-primary)' }}>
                Save Metadata
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Responsive Image Sizes Inspector Modal */}
      {variantsModalItem && variantsModalItem.variants && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl p-6 space-y-4 shadow-xl border border-[#E4E6DF]">
            <div className="flex items-center justify-between border-b border-[#EBEDE7] pb-3">
              <h3 className="text-sm font-semibold text-stone-900">Responsive Image Variants (WebP &amp; AVIF)</h3>
              <button type="button" onClick={() => setVariantsModalItem(null)} className="text-stone-500">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {Object.entries(variantsModalItem.variants).map(([key, url]) =>
                url ? (
                  <div key={key} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-stone-50 border border-[#E4E6DF]">
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-800 uppercase text-[11px]">{key}</p>
                      <p className="font-mono text-[11px] text-stone-500 truncate">{url}</p>
                    </div>
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--ku-primary)] hover:underline shrink-0 inline-flex items-center gap-1"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ) : null
              )}
            </div>
          </div>
        </div>
      )}

      {/* Media Library Picker Modal */}
      {libraryPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[85vh] bg-white rounded-2xl p-6 flex flex-col gap-4 shadow-xl border border-[#E4E6DF]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBEDE7] pb-3">
              <h3 className="text-sm font-semibold text-stone-900">Select Asset from Media Library</h3>
              <div className="flex items-center gap-2">
                {(['all', 'image', 'video'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setLibraryFilter(tab)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize ${
                      libraryFilter === tab ? 'bg-[var(--ku-primary)] text-white' : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
                <button type="button" onClick={() => setLibraryPickerOpen(false)} className="ml-2 text-stone-500">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-3">
              {mediaLibrary
                .filter((lib) => libraryFilter === 'all' || lib.file_type === libraryFilter)
                .map((lib) => (
                  <button
                    key={lib.id}
                    type="button"
                    onClick={() => void handleAttachFromLibrary(lib)}
                    className="group text-left rounded-xl border border-[#E4E6DF] overflow-hidden hover:border-[var(--ku-primary)] transition-colors bg-white"
                  >
                    <div className="aspect-square bg-stone-100 relative overflow-hidden">
                      <img
                        src={lib.thumbnail_url || lib.variants?.thumbnail || lib.file_url}
                        alt={lib.file_name}
                        className="h-full w-full object-cover"
                      />
                      {lib.file_type === 'video' && (
                        <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-semibold">
                          VIDEO
                        </span>
                      )}
                    </div>
                    <div className="p-2 text-[11px]">
                      <p className="font-semibold text-stone-800 truncate">{lib.file_name}</p>
                      <p className="font-mono text-stone-400">{formatBytes(lib.file_size)}</p>
                    </div>
                  </button>
                ))}
              {mediaLibrary.length === 0 && (
                <div className="col-span-full py-10 text-center text-xs text-stone-500">
                  Your Media Library is empty. Upload files to build your reusable library.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal (No autoplay with sound) */}
      {previewItem && (
        <MediaPreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />
      )}
    </div>
  );
};

/* ============================================================================
 * 2. CENTRALIZED MEDIA LIBRARY PANEL (Admin Navigation -> Media Library)
 * ============================================================================ */

interface MediaLibraryPanelProps {
  mediaLibrary: MediaLibraryItem[];
  productMedia: ProductMedia[];
  products: Product[];
  settings: StoreSettings;
  onSaveMediaSettings: (next: {
    maxVideoSizeMb: number;
    autoCompressVideo: boolean;
    generateHls: boolean;
  }) => Promise<void>;
}

export const MediaLibraryPanel: React.FC<MediaLibraryPanelProps> = ({
  mediaLibrary,
  productMedia,
  products,
  settings,
  onSaveMediaSettings,
}) => {
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [typeTab, setTypeTab] = useState<'all' | 'image' | 'video'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [productFilter, setProductFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'size-desc' | 'size-asc'>('newest');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showConfig, setShowConfig] = useState(false);
  const [detailAsset, setDetailAsset] = useState<MediaLibraryItem | null>(null);

  // In-Use Confirmation Modal state
  const [inUseConfirm, setInUseConfirm] = useState<{
    items: MediaLibraryItem[];
    usages: Array<{ fileName: string; productNames: string[] }>;
  } | null>(null);

  // Media settings draft
  const initialMediaCfg = settings.mediaSettings || {
    maxVideoSizeMb: 50,
    autoCompressVideo: true,
    generateHls: false,
  };
  const [maxVideoSizeMb, setMaxVideoSizeMb] = useState(initialMediaCfg.maxVideoSizeMb);
  const [autoCompressVideo, setAutoCompressVideo] = useState(initialMediaCfg.autoCompressVideo);
  const [generateHls, setGenerateHls] = useState(initialMediaCfg.generateHls);

  const loadStorageStats = useCallback(async () => {
    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/media/storage-stats', { headers });
      if (resp.ok) {
        setStats((await resp.json()) as StorageStats);
      }
    } catch {
      // Ignore transient offline error
    }
  }, []);

  useEffect(() => {
    void loadStorageStats();
  }, [loadStorageStats, mediaLibrary.length]);

  // Compute product linkage map for each media library file_url
  const usageMap = useMemo(() => {
    const map = new Map<string, Product[]>();
    const addLink = (url: string | undefined, prod: Product) => {
      if (!url) return;
      const list = map.get(url) || [];
      if (!list.some((p) => p.id === prod.id)) list.push(prod);
      map.set(url, list);
    };

    for (const prod of products) {
      prod.images?.forEach((img) => addLink(img, prod));
      addLink(prod.videoUrl, prod);
    }
    for (const pm of productMedia) {
      const prod = products.find((p) => p.id === pm.product_id);
      if (prod) {
        addLink(pm.file_url, prod);
        if (pm.variants?.detail) addLink(pm.variants.detail, prod);
      }
    }
    return map;
  }, [products, productMedia]);

  const filteredAssets = useMemo(() => {
    const now = Date.now();
    const q = searchQuery.trim().toLowerCase();

    const list = mediaLibrary.filter((item) => {
      if (typeTab !== 'all' && item.file_type !== typeTab) return false;
      if (q && !item.file_name.toLowerCase().includes(q)) return false;

      if (dateFilter !== 'all') {
        const ms = timestampToMs(item.created_at);
        if (ms > 0) {
          const days = (now - ms) / 86400000;
          if (dateFilter === 'today' && days > 1) return false;
          if (dateFilter === '7d' && days > 7) return false;
          if (dateFilter === '30d' && days > 30) return false;
        }
      }

      const linkedProds = usageMap.get(item.file_url) || [];
      if (productFilter === 'unused' && linkedProds.length > 0) return false;
      if (productFilter !== 'all' && productFilter !== 'unused') {
        if (!linkedProds.some((p) => p.id === productFilter)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'size-desc') return (b.file_size || 0) - (a.file_size || 0);
      if (sortBy === 'size-asc') return (a.file_size || 0) - (b.file_size || 0);
      const msA = timestampToMs(a.created_at);
      const msB = timestampToMs(b.created_at);
      return sortBy === 'oldest' ? msA - msB : msB - msA;
    });
  }, [mediaLibrary, typeTab, searchQuery, dateFilter, productFilter, sortBy, usageMap]);

  const handleLibraryUploadImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setErrorMsg('');
    setNotice('');
    try {
      const fd = new FormData();
      Array.from(files).slice(0, 12).forEach((f) => fd.append('images', f));
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/media/upload-images', { method: 'POST', headers, body: fd });
      const data = (await resp.json()) as { items?: UploadedImageResult[]; error?: string };
      if (!resp.ok || !data.items) throw new Error(data.error || 'Upload failed.');
      const uploader = auth.currentUser?.email || 'Admin';
      for (const up of data.items) {
        await saveMediaLibraryItemAdmin({
          id: makeSafeId('lib'),
          file_name: up.originalName.slice(0, 240),
          file_type: 'image',
          mime_type: up.mimeType,
          file_url: up.fileUrl,
          thumbnail_url: up.thumbnailUrl,
          variants: up.variants,
          file_size: up.fileSize,
          width: up.width,
          height: up.height,
          uploaded_by: uploader,
        });
      }
      setNotice(`Added ${data.items.length} optimized image(s) to Media Library.`);
      void loadStorageStats();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleLibraryUploadVideo = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('video', file);
      fd.append('maxSizeMb', String(maxVideoSizeMb));
      fd.append('compress', String(autoCompressVideo));
      fd.append('generateHls', String(generateHls));
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/media/upload-video', { method: 'POST', headers, body: fd });
      const data = (await resp.json()) as UploadedVideoResult & { error?: string };
      if (!resp.ok || !data.fileUrl) throw new Error(data.error || 'Video upload failed.');
      await saveMediaLibraryItemAdmin({
        id: makeSafeId('lib'),
        file_name: file.name.slice(0, 240),
        file_type: 'video',
        mime_type: file.type || 'video/mp4',
        file_url: data.fileUrl,
        thumbnail_url: data.thumbnailUrl,
        file_size: data.fileSize,
        width: data.width,
        height: data.height,
        duration: data.duration,
        uploaded_by: auth.currentUser?.email || 'Admin',
      });
      setNotice('Video added to Media Library with extracted poster frame.');
      void loadStorageStats();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDirectSignedUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setErrorMsg('');
    setNotice('');
    try {
      const headers = await getAdminAuthHeaders();
      const folder = file.type.startsWith('video/') ? 'videos' : 'images';
      const signResp = await fetch('/api/media/signed-upload-url', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          contentType: file.type || 'application/octet-stream',
          folder,
        }),
      });
      const signData = (await signResp.json()) as {
        provider?: string;
        uploadUrl?: string;
        publicUrl?: string;
        headers?: Record<string, string>;
        error?: string;
      };
      if (!signResp.ok || !signData.uploadUrl || !signData.publicUrl) {
        throw new Error(signData.error || 'Could not obtain signed upload URL.');
      }
      const putResp = await fetch(signData.uploadUrl, {
        method: 'PUT',
        headers: signData.headers || { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!putResp.ok) throw new Error('Direct signed upload failed.');

      await saveMediaLibraryItemAdmin({
        id: makeSafeId('lib'),
        file_name: file.name.slice(0, 240),
        file_type: file.type.startsWith('video/') ? 'video' : 'image',
        mime_type: file.type || 'application/octet-stream',
        file_url: signData.publicUrl,
        file_size: file.size,
        uploaded_by: auth.currentUser?.email || 'Admin',
      });
      setNotice(`Uploaded directly via ${signData.provider === 'r2' ? 'Cloudflare R2' : 'Signed CDN Endpoint'}.`);
      void loadStorageStats();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Signed upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleBulkDownload = async () => {
    const items = mediaLibrary.filter((m) => selectedIds.includes(m.id));
    const urls = items.map((m) => m.file_url).filter((u) => u.startsWith('/uploads/'));
    if (urls.length === 0) {
      setErrorMsg('Select at least one local uploaded asset to download as ZIP.');
      return;
    }
    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/media/bulk-download', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls }),
      });
      if (!resp.ok) {
        const d = (await resp.json()) as { error?: string };
        throw new Error(d.error || 'ZIP export failed.');
      }
      const blob = await resp.blob();
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `khidmatul-media-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(dlUrl);
      setNotice(`Exported ${urls.length} asset(s) as ZIP archive.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const executeAssetDeletion = async (items: MediaLibraryItem[]) => {
    const fileUrlsToDelete: string[] = [];
    for (const item of items) {
      fileUrlsToDelete.push(item.file_url);
      if (item.thumbnail_url) fileUrlsToDelete.push(item.thumbnail_url);
      if (item.variants) {
        Object.values(item.variants).forEach((v) => {
          if (typeof v === 'string') fileUrlsToDelete.push(v);
        });
      }
    }
    try {
      const headers = await getAdminAuthHeaders();
      await fetch('/api/media/delete-files', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: fileUrlsToDelete }),
      });
      await deleteMediaLibraryItemsAdmin(items);
      // Also clean matching product_media references if confirmed
      const deletedSet = new Set(items.map((i) => i.file_url));
      const linkedPm = productMedia.filter((pm) => deletedSet.has(pm.file_url));
      for (const pm of linkedPm) {
        await deleteProductMediaAdmin(pm);
      }
      setSelectedIds([]);
      setInUseConfirm(null);
      setDetailAsset(null);
      setNotice(`Deleted ${items.length} media asset(s) from library and storage.`);
      void loadStorageStats();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const requestDeleteAssets = (items: MediaLibraryItem[]) => {
    if (items.length === 0) return;
    const usages: Array<{ fileName: string; productNames: string[] }> = [];
    for (const item of items) {
      const linked = (usageMap.get(item.file_url) || []).filter((p) => p.published);
      if (linked.length > 0) {
        usages.push({
          fileName: item.file_name,
          productNames: linked.map((p) => p.name),
        });
      }
    }
    if (usages.length > 0) {
      setInUseConfirm({ items, usages });
    } else {
      void executeAssetDeletion(items);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
            Centralized Media Library
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Manage WebP/AVIF product photos, FFmpeg/HLS videos, and bulk CDN exports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Processing Settings
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] bg-white text-xs font-semibold text-stone-700 cursor-pointer hover:bg-stone-50">
            <Link2 className="h-3.5 w-3.5" />
            Direct Signed Upload
            <input type="file" onChange={handleDirectSignedUpload} className="hidden" />
          </label>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--ku-primary)] bg-white text-[var(--ku-primary)] text-xs font-semibold cursor-pointer hover:bg-[var(--ku-primary-soft)]">
            <Video className="h-3.5 w-3.5" />
            Upload Video
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              onChange={(e) => {
                void handleLibraryUploadVideo(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer hover:opacity-95" style={{ background: 'var(--ku-gradient-primary)' }}>
            <Upload className="h-3.5 w-3.5" />
            Upload Images
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => {
                void handleLibraryUploadImages(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Live Storage & File Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-4">
          <p className="text-xs text-stone-500">Total Storage Used</p>
          <p className="text-xl font-mono font-bold text-stone-900 mt-1">
            {stats ? formatBytes(stats.totalBytes) : '—'}
          </p>
          <p className="text-[11px] text-stone-400 mt-0.5">
            {stats ? `${stats.totalFiles} stored files` : 'Scanning storage...'}
          </p>
        </div>
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-4">
          <p className="text-xs text-stone-500">Product Images</p>
          <p className="text-xl font-mono font-bold text-[var(--ku-primary)] mt-1">
            {mediaLibrary.filter((m) => m.file_type === 'image').length} assets
          </p>
          <p className="text-[11px] text-stone-400 mt-0.5">
            {stats ? formatBytes(stats.breakdown.images.bytes) : 'WebP + AVIF variants'}
          </p>
        </div>
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-4">
          <p className="text-xs text-stone-500">Product Videos</p>
          <p className="text-xl font-mono font-bold text-stone-900 mt-1">
            {mediaLibrary.filter((m) => m.file_type === 'video').length} videos
          </p>
          <p className="text-[11px] text-stone-400 mt-0.5">
            {stats ? formatBytes(stats.breakdown.videos.bytes) : 'MP4 / HLS streams'}
          </p>
        </div>
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-4">
          <p className="text-xs text-stone-500">Storage &amp; CDN Engine</p>
          <p className="text-xs font-semibold text-stone-900 mt-1.5 leading-snug">
            {stats?.storageDriver || 'Sharp WebP/AVIF + FFmpeg'}
          </p>
          <p className="text-[11px] text-stone-400 mt-0.5">
            Review media: {stats ? formatBytes(stats.breakdown.reviews.bytes) : '0 KB'}
          </p>
        </div>
      </div>

      {/* Collapsible Video Processing Config */}
      {showConfig && (
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-stone-900">Video Upload &amp; FFmpeg Optimization Settings</h2>
          <div className="flex flex-wrap items-center gap-6 text-xs">
            <label className="flex items-center gap-2">
              <span className="font-semibold text-stone-700">Max Video Size (MB):</span>
              <input
                type="number"
                min={5}
                max={200}
                value={maxVideoSizeMb}
                onChange={(e) => setMaxVideoSizeMb(Number(e.target.value))}
                className="w-20 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="flex items-center gap-2 font-medium text-stone-700">
              <input
                type="checkbox"
                checked={autoCompressVideo}
                onChange={(e) => setAutoCompressVideo(e.target.checked)}
              />
              Auto-Compress MP4 (FFmpeg 720p H.264)
            </label>
            <label className="flex items-center gap-2 font-medium text-stone-700">
              <input
                type="checkbox"
                checked={generateHls}
                onChange={(e) => setGenerateHls(e.target.checked)}
              />
              Generate Adaptive HLS (.m3u8)
            </label>
            <button
              type="button"
              onClick={async () => {
                await onSaveMediaSettings({ maxVideoSizeMb, autoCompressVideo, generateHls });
                setNotice('Media processing configuration saved.');
                setShowConfig(false);
              }}
              className="px-4 py-1.5 rounded-lg text-white font-semibold hover:opacity-95"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              Save Config
            </button>
          </div>
        </div>
      )}

      {uploading && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-xs text-[var(--ku-primary)] font-medium">
          <Loader2 className="h-4 w-4 animate-spin" />
          Uploading and processing media...
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-xs text-[var(--ku-primary)] font-medium">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-center justify-between p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')}><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* Search, Filter & Bulk Actions Bar */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
            {(
              [
                ['all', `All (${mediaLibrary.length})`],
                ['image', `Images (${mediaLibrary.filter((m) => m.file_type === 'image').length})`],
                ['video', `Videos (${mediaLibrary.filter((m) => m.file_type === 'video').length})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTypeTab(k)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                  typeTab === k ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-stone-400 absolute left-2.5 top-2.5" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search filenames..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-xs"
              />
            </div>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
              className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-1.5 bg-white"
            >
              <option value="all">Any Date</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
            <select
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-1.5 bg-white max-w-[180px]"
            >
              <option value="all">All Products</option>
              <option value="unused">Unused Assets</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-1.5 bg-white"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="size-desc">Largest Size</option>
              <option value="size-asc">Smallest Size</option>
            </select>
          </div>
        </div>

        {/* Bulk Selection Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EBEDE7] text-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === filteredAssets.length
                    ? []
                    : filteredAssets.map((a) => a.id)
                )
              }
              className="inline-flex items-center gap-1.5 font-semibold text-stone-700 hover:text-stone-900"
            >
              {selectedIds.length > 0 && selectedIds.length === filteredAssets.length ? (
                <CheckSquare className="h-4 w-4 text-[var(--ku-primary)]" />
              ) : (
                <Square className="h-4 w-4 text-stone-400" />
              )}
              {selectedIds.length > 0 ? `${selectedIds.length} Selected` : 'Select All'}
            </button>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleBulkDownload()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] font-semibold text-stone-700 hover:bg-stone-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download ZIP
              </button>
              <button
                type="button"
                onClick={() =>
                  requestDeleteAssets(mediaLibrary.filter((m) => selectedIds.includes(m.id)))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Selected
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Asset Grid */}
      {filteredAssets.length === 0 ? (
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-12 text-center text-xs text-stone-500">
          No media assets match your current filter. Upload images or videos above to populate your CDN library.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {filteredAssets.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            const linked = usageMap.get(item.file_url) || [];
            const thumb = item.thumbnail_url || item.variants?.card || item.file_url;
            return (
              <div
                key={item.id}
                className={`bg-white border rounded-xl overflow-hidden transition-all flex flex-col ${
                  isSelected ? 'border-[var(--ku-primary)] ring-2 ring-[var(--ku-primary)]/20' : 'border-[#E4E6DF]'
                }`}
              >
                <div className="aspect-square bg-stone-100 relative group">
                  <button
                    type="button"
                    onClick={() => setDetailAsset(item)}
                    className="w-full h-full block text-left"
                  >
                    <img src={thumb} alt={item.file_name} className="w-full h-full object-cover" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds((prev) =>
                        prev.includes(item.id)
                          ? prev.filter((id) => id !== item.id)
                          : [...prev, item.id]
                      )
                    }
                    aria-label={`Select ${item.file_name}`}
                    className={`absolute top-2 left-2 h-6 w-6 rounded-md flex items-center justify-center border shadow-sm ${
                      isSelected
                        ? 'bg-[var(--ku-primary)] border-[var(--ku-primary)] text-white'
                        : 'bg-white/90 border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-stone-600'
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                  </button>
                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-semibold uppercase">
                    {item.file_type}
                  </span>
                  {linked.length > 0 && (
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-[var(--ku-primary)] text-white text-[10px] font-semibold">
                      Used in {linked.length}
                    </span>
                  )}
                </div>
                <div className="p-2.5 flex-1 flex flex-col justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-stone-900 truncate" title={item.file_name}>
                      {item.file_name}
                    </p>
                    <p className="text-[10px] font-mono text-stone-400">
                      {formatBytes(item.file_size)}
                      {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#EBEDE7] pt-2">
                    <button
                      type="button"
                      onClick={() => setDetailAsset(item)}
                      className="text-[11px] font-semibold text-[var(--ku-primary)] hover:underline"
                    >
                      Inspect
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeleteAssets([item])}
                      className="text-rose-600 hover:text-rose-800"
                      title="Delete Asset"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Asset Detail & Variant Modal */}
      {detailAsset && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl overflow-hidden shadow-2xl border border-[#E4E6DF] max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#E4E6DF] flex items-center justify-between">
              <p className="text-sm font-semibold text-stone-900 truncate">{detailAsset.file_name}</p>
              <button type="button" onClick={() => setDetailAsset(null)} className="text-stone-500">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <div className="bg-stone-100 rounded-xl overflow-hidden flex items-center justify-center max-h-80">
                {detailAsset.file_type === 'video' ? (
                  <video
                    src={detailAsset.file_url}
                    poster={detailAsset.thumbnail_url}
                    controls
                    className="max-h-80 w-full"
                  />
                ) : (
                  <img
                    src={detailAsset.file_url}
                    alt={detailAsset.file_name}
                    className="max-h-80 object-contain"
                  />
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-stone-50 p-3 rounded-xl">
                <div>
                  <span className="text-stone-500 block">Size</span>
                  <span className="font-mono font-semibold">{formatBytes(detailAsset.file_size)}</span>
                </div>
                <div>
                  <span className="text-stone-500 block">Dimensions</span>
                  <span className="font-mono font-semibold">
                    {detailAsset.width && detailAsset.height
                      ? `${detailAsset.width}×${detailAsset.height}`
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-stone-500 block">Uploaded By</span>
                  <span className="font-semibold truncate block">{detailAsset.uploaded_by}</span>
                </div>
                <div>
                  <span className="text-stone-500 block">Linked Products</span>
                  <span className="font-semibold">
                    {(usageMap.get(detailAsset.file_url) || []).length}
                  </span>
                </div>
              </div>
              <div className="space-y-1.5 text-xs">
                <p className="font-semibold text-stone-800">Primary Asset URL</p>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={detailAsset.file_url}
                    className="flex-1 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-1.5 font-mono text-[11px] bg-stone-50"
                  />
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(detailAsset.file_url)}
                    className="px-3 py-1.5 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-xs font-semibold hover:bg-stone-50"
                  >
                    Copy
                  </button>
                </div>
              </div>
              {detailAsset.variants && (
                <div className="space-y-1.5 text-xs">
                  <p className="font-semibold text-stone-800">Optimized Responsive Variants</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {Object.entries(detailAsset.variants).map(([k, v]) =>
                      v ? (
                        <div key={k} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-stone-50 border border-[#E4E6DF]">
                          <span className="font-semibold uppercase text-[10px] text-stone-700">{k}</span>
                          <a href={v} target="_blank" rel="noreferrer" className="text-[var(--ku-primary)] hover:underline font-mono text-[10px]">
                            View
                          </a>
                        </div>
                      ) : null
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* In-Use Deletion Protection Modal */}
      {inUseConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 space-y-4 shadow-2xl border border-amber-300">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-stone-900">
                  Media Currently Used by Published Products
                </h3>
                <p className="text-xs text-stone-600">
                  Deleting these assets will also remove them from the active storefront listings below:
                </p>
              </div>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-2 text-xs bg-amber-50/60 border border-amber-200 rounded-xl p-3">
              {inUseConfirm.usages.map((u, i) => (
                <div key={i}>
                  <p className="font-semibold text-stone-900">{u.fileName}</p>
                  <p className="text-stone-600">Products: {u.productNames.join(', ')}</p>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInUseConfirm(null)}
                className="px-4 py-2 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeAssetDeletion(inUseConfirm.items)}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Confirm Delete Anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * Shared Preview Modal for Admin Product Media
 * ============================================================================ */

const MediaPreviewModal: React.FC<{ item: ProductMedia; onClose: () => void }> = ({
  item,
  onClose,
}) => {
  const isVid = isVideoMediaType(item.media_type);
  const ytId = item.media_type === 'youtube' ? extractYouTubeId(item.file_url) : null;
  const vimId = item.media_type === 'vimeo' ? extractVimeoId(item.file_url) : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-stone-950 rounded-2xl overflow-hidden border border-stone-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 flex items-center justify-between border-b border-stone-800 text-white text-xs">
          <span className="font-semibold truncate">{item.title || item.file_url}</span>
          <button type="button" onClick={onClose} className="p-1 text-stone-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="aspect-video bg-black flex items-center justify-center">
          {isVid ? (
            ytId ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0`}
                title={item.title || 'YouTube preview'}
                allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            ) : vimId ? (
              <iframe
                src={`https://player.vimeo.com/video/${vimId}`}
                title={item.title || 'Vimeo preview'}
                allow="fullscreen; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            ) : (
              <video
                src={item.file_url}
                poster={item.thumbnail_url}
                controls
                playsInline
                className="w-full h-full object-contain"
              />
            )
          ) : (
            <img
              src={item.variants?.highRes || item.file_url}
              alt={item.alt_text || item.title || 'Preview'}
              className="max-h-full max-w-full object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
};
