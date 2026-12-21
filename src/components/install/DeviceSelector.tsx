import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface GuideChapter {
  title: string;
  text: string;
  image_url?: string;
}

interface DeviceGuide {
  id: string;
  brand: string;
  model: string;
  guide_chapters: GuideChapter[];
  active: boolean;
}

export function DeviceSelector() {
  const [guides, setGuides] = useState<DeviceGuide[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [selectedBrand, setSelectedBrand] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [activeChapters, setActiveChapters] = useState<GuideChapter[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("device_guides")
        .select("*")
        .eq("active", true)
        .order("brand");
      const typedData = (data ?? []) as unknown as DeviceGuide[];
      setGuides(typedData);
      setBrands([...new Set(typedData.map((g) => g.brand))].sort());
    })();
  }, []);

  useEffect(() => {
    if (selectedBrand) {
      setModels(guides.filter((g) => g.brand === selectedBrand).map((g) => g.model).sort());
      setSelectedModel("");
      setActiveChapters([]);
    } else {
      setModels([]);
      setSelectedModel("");
      setActiveChapters([]);
    }
  }, [selectedBrand, guides]);

  useEffect(() => {
    if (selectedBrand && selectedModel) {
      const guide = guides.find((g) => g.brand === selectedBrand && g.model === selectedModel);
      if (guide && Array.isArray(guide.guide_chapters) && guide.guide_chapters.length > 0) {
        setActiveChapters(guide.guide_chapters as GuideChapter[]);
      } else {
        setActiveChapters([]);
      }
    }
  }, [selectedModel, selectedBrand, guides]);

  if (brands.length === 0) return null;

  return (
    <section aria-labelledby="device-heading" className="space-y-3">
      <div>
        <h2 id="device-heading" className="font-display text-3xl font-bold">
          Tipps für dein Handy
        </h2>
        <p className="mt-1 text-[15px] text-muted-foreground">Für einige Geräte gibt es zusätzliche Hinweise, etwa zur Weitwinkel-Kamera.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select value={selectedBrand} onValueChange={setSelectedBrand}>
          <SelectTrigger className="h-12 text-base" aria-label="Marke">
            <SelectValue placeholder="Marke wählen" />
          </SelectTrigger>
          <SelectContent>
            {brands.map((b) => (
              <SelectItem key={b} value={b}>
                {b}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={selectedModel} onValueChange={setSelectedModel} disabled={!selectedBrand}>
          <SelectTrigger className="h-12 text-base" aria-label="Modell">
            <SelectValue placeholder="Modell wählen" />
          </SelectTrigger>
          <SelectContent>
            {models.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {activeChapters.length > 0 && (
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
          {activeChapters.map((ch, i) => (
            <li key={i} className="px-4 py-3">
              <h3 className="font-medium">{ch.title}</h3>
              <p className="mt-0.5 whitespace-pre-line text-[15px] leading-relaxed text-muted-foreground">{ch.text}</p>
              {ch.image_url && <img src={ch.image_url} alt={ch.title} className="mt-2 max-w-full rounded-md border border-border" loading="lazy" />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
