"use client";

// One tap. Pick the photo and it goes, no second button.
export function PhotoPicker({ label }: { label: string }) {
  return (
    <label className="btn cursor-pointer">
      {label}
      <input
        type="file"
        name="photo"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          if (e.currentTarget.files?.length) e.currentTarget.form?.requestSubmit();
        }}
      />
    </label>
  );
}
