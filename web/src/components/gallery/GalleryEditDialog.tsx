import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { useGalleryAdmin } from "@/hooks/useGallery";
import { type GalleryPhoto, PHOTO_CATEGORIES, type PhotoCategory } from "@/types/gallery";
import { assetUrl } from "@/lib/api";

interface GalleryEditDialogProps {
  photo: GalleryPhoto | null;
  onClose: () => void;
}

const GalleryEditDialog = ({ photo, onClose }: GalleryEditDialogProps) => {
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [altText, setAltText] = useState("");
  const [category, setCategory] = useState<PhotoCategory>("Birds");
  const [featured, setFeatured] = useState(false);
  const { update, move } = useGalleryAdmin();
  const { toast } = useToast();

  useEffect(() => {
    if (!photo) return;
    setTitle(photo.title ?? "");
    setCaption(photo.caption ?? "");
    setAltText(photo.alt_text ?? "");
    setCategory(photo.category);
    setFeatured(photo.is_featured);
  }, [photo]);

  const save = async () => {
    if (!photo) return;
    try {
      await update.mutateAsync({
        id: photo.id,
        edit: { title: title || null, caption: caption || null, alt_text: altText || null, category, is_featured: featured },
      });
      toast({ title: "Photo updated" });
      onClose();
    } catch (error) {
      toast({ title: "Couldn't save", description: (error as Error).message, variant: "destructive" });
    }
  };

  const moveToFront = async () => {
    if (!photo) return;
    await move.mutateAsync({ id: photo.id, direction: "first" });
    toast({ title: "Moved to the front of the gallery" });
  };

  return (
    <Dialog open={!!photo} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-playfair">Edit photo</DialogTitle>
        </DialogHeader>
        {photo && (
          <div className="space-y-3">
            <img src={assetUrl(photo.urls.medium)} alt="" className="w-full max-h-56 object-contain rounded-lg bg-cream" />
            <div>
              <label htmlFor="edit-title" className="block text-sm font-medium mb-1">Title</label>
              <Input id="edit-title" value={title} onChange={e => setTitle(e.target.value)} maxLength={150} />
            </div>
            <div>
              <label htmlFor="edit-caption" className="block text-sm font-medium mb-1">Caption</label>
              <Input id="edit-caption" value={caption} onChange={e => setCaption(e.target.value)} maxLength={500} />
            </div>
            <div>
              <label htmlFor="edit-alt" className="block text-sm font-medium mb-1">
                Alt text <span className="text-charcoal/50 font-normal">(describes the photo for screen readers and Google)</span>
              </label>
              <Input id="edit-alt" value={altText} onChange={e => setAltText(e.target.value)} maxLength={300}
                placeholder="e.g. Buff Orpington hen standing on grass" />
            </div>
            <div>
              <label htmlFor="edit-category" className="block text-sm font-medium mb-1">Category</label>
              <select id="edit-category" value={category} onChange={e => setCategory(e.target.value as PhotoCategory)}
                className="w-full h-10 text-sm border border-input rounded-md px-2 bg-white font-inter">
                {PHOTO_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={featured} onChange={e => setFeatured(e.target.checked)} className="h-4 w-4" />
              Featured photo
            </label>
          </div>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={moveToFront} disabled={move.isPending}>Move to front</Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={save} disabled={update.isPending} className="bg-warmBrown hover:bg-warmBrown/90 text-white">
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default GalleryEditDialog;
