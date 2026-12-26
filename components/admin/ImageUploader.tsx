"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";

type Props = {
  value?: string;
  onChange: (url: string) => void;
  label?: string;
  disabled?: boolean;
  folder?: "products" | "salesmen";
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export default function ImageUploader({
  value = "",
  onChange,
  label = "Product Image",
  disabled = false,
  folder = "products",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(value);

  // Sync external image URL
  useEffect(() => {
    setPreview(value);
  }, [value]);

  // Cleanup temporary preview URL on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const clearObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) return;

    // Allow selecting the same file again
    event.target.value = "";

    // File type validation
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error("Only JPG, PNG, WEBP or GIF images are allowed.");
      return;
    }

    // File size validation
    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      toast.error("Image must be greater than 0 and less than 5 MB.");
      return;
    }

    const previousPreview = preview;
    const localPreview = URL.createObjectURL(file);

    clearObjectUrl();
    objectUrlRef.current = localPreview;

    setPreview(localPreview);

    const formData = new FormData();

    formData.append("file", file);
    formData.append("folder", folder);

    try {
      setLoading(true);

      const response = await fetch("/api/products/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok || !data.success || !data.url) {
        throw new Error(data.message || "Image upload failed.");
      }

      // Replace local preview with Cloudinary URL
      clearObjectUrl();

      setPreview(data.url);
      onChange(data.url);

      toast.success("Image uploaded successfully.");
    } catch (error) {
      // Restore previous image
      clearObjectUrl();

      setPreview(previousPreview);

      toast.error(
        error instanceof Error ? error.message : "Image upload failed."
      );
    } finally {
      setLoading(false);
    }
  };

  const removeImage = () => {
    if (loading || disabled) return;

    clearObjectUrl();

    setPreview("");
    onChange("");

    if (inputRef.current) {
      inputRef.current.value = "";
    }

    toast.success("Image removed.");
  };

  return (
    <div className="space-y-3">
      {/* Label */}
      <label className="block text-sm font-semibold text-slate-700">
        {label}
      </label>

      {/* Upload Container */}
      <div className="flex flex-col gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 sm:flex-row sm:items-center">
        {/* Image Preview */}
        <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {preview ? (
            <img
              src={preview}
              alt="Uploaded image preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <ImagePlus size={32} className="text-slate-300" />
          )}
        </div>

        {/* Upload Controls */}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-800">
            {preview ? "Photo selected" : "Upload profile photo"}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            JPG, PNG, WEBP or GIF · Maximum 5 MB
          </p>

          {/* Buttons */}
          <div className="mt-4 flex flex-wrap gap-2">
            {/* Choose / Change */}
            <button
              type="button"
              disabled={loading || disabled}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Upload size={16} />
              )}

              {loading
                ? "Uploading..."
                : preview
                  ? "Change Photo"
                  : "Choose Photo"}
            </button>

            {/* Remove */}
            {preview && (
              <button
                type="button"
                disabled={loading || disabled}
                onClick={removeImage}
                className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 size={16} />
                Remove
              </button>
            )}
          </div>

          {/* Upload Status */}
          {loading && (
            <p className="mt-2 text-xs font-medium text-blue-600">
              Uploading image to secure storage...
            </p>
          )}
        </div>
      </div>

      {/* Hidden File Input */}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleFile}
        disabled={loading || disabled}
        className="hidden"
      />
    </div>
  );
}
