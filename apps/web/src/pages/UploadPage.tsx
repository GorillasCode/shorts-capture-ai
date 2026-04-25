import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useUploadVideo } from '@/features/videos/useUploadVideo';
import { Spinner } from '@/components/Spinner';
import { formatFileSize } from '@/utils/format';

const ACCEPTED_TYPES = ['video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/webm', 'video/x-matroska', 'video/mpeg'];
const MAX_SIZE_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB

const LANGUAGE_OPTIONS = [
  { value: '', label: 'Auto-detect' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'it', label: 'Italian' },
  { value: 'ja', label: 'Japanese' },
  { value: 'zh', label: 'Chinese' },
];

export function UploadPage() {
  const navigate = useNavigate();
  const { upload, isUploading, progress, error } = useUploadVideo();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [language, setLanguage] = useState('');
  const [scoringContext, setScoringContext] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const validateFile = (file: File): string | null => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      return `Unsupported file type: ${file.type || 'unknown'}. Accepted: MP4, MOV, AVI, WebM, MKV`;
    }
    if (file.size > MAX_SIZE_BYTES) {
      return `File too large: ${formatFileSize(file.size)}. Maximum: 4 GB`;
    }
    return null;
  };

  const handleFileSelect = (file: File) => {
    const err = validateFile(file);
    if (err) {
      setValidationError(err);
      setSelectedFile(null);
    } else {
      setValidationError(null);
      setSelectedFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;

    const result = await upload(selectedFile, language || undefined, scoringContext.trim() || undefined);
    if (result) {
      navigate(`/videos/${result.videoId}`);
    }
  };

  const displayError = validationError ?? error;

  return (
    <div style={{ maxWidth: 600, margin: '0 auto' }}>
      <div className="page-header">
        <div>
          <h1 className="page-header__title">Upload Video</h1>
          <p className="page-header__subtitle">
            We'll automatically extract and score the best clips.
          </p>
        </div>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)}>
        {/* Drop zone */}
        <div
          className={`upload-zone ${isDragging ? 'upload-zone--dragging' : ''}`}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          style={{ marginBottom: 20 }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_TYPES.join(',')}
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileSelect(file);
            }}
          />
          {selectedFile ? (
            <>
              <div className="upload-zone__icon">🎬</div>
              <div className="upload-zone__title">{selectedFile.name}</div>
              <div className="upload-zone__hint">{formatFileSize(selectedFile.size)} · Click to change</div>
            </>
          ) : (
            <>
              <div className="upload-zone__icon">📁</div>
              <div className="upload-zone__title">Drop your video here, or click to browse</div>
              <div className="upload-zone__hint">MP4, MOV, AVI, WebM, MKV up to 4 GB</div>
            </>
          )}
        </div>

        {/* Language selector */}
        <div className="form-group" style={{ marginBottom: 20 }}>
          <label className="form-label" htmlFor="language">
            Language (optional)
          </label>
          <select
            id="language"
            className="form-input form-select"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="text-muted text-sm">
            Specifying the language improves transcription accuracy.
          </span>
        </div>

        {/* Scoring context */}
        <div className="form-group" style={{ marginBottom: 20 }}>
          <label className="form-label" htmlFor="scoring-context">
            Context for clip selection (optional)
          </label>
          <textarea
            id="scoring-context"
            className="form-input"
            rows={3}
            maxLength={2000}
            placeholder="e.g. Focus on moments where I explain key concepts or tell a story"
            value={scoringContext}
            onChange={(e) => setScoringContext(e.target.value)}
          />
          <span className="text-muted text-sm">
            Helps the AI prioritize clips that match your intent.
          </span>
        </div>

        {/* Error */}
        {displayError && (
          <div
            style={{
              padding: '10px 14px',
              background: 'var(--color-danger-light)',
              color: '#991b1b',
              borderRadius: 'var(--radius)',
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            {displayError}
          </div>
        )}

        {/* Upload progress */}
        {isUploading && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
              <span className="text-muted">Uploading…</span>
              <span style={{ fontWeight: 500 }}>{progress}%</span>
            </div>
            <div className="progress-bar">
              <div className="progress-bar__fill" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        <button
          type="submit"
          className="btn btn--primary btn--full btn--lg"
          disabled={!selectedFile || isUploading}
        >
          {isUploading ? (
            <>
              <Spinner size="sm" variant="light" />
              Uploading…
            </>
          ) : (
            'Upload & Process'
          )}
        </button>
      </form>
    </div>
  );
}
