"use client";

import { useEffect, useRef, useState } from "react";
import type { ExportResult, PublicAsset } from "@/lib/shared/types";
import { MAX_STICKER_DURATION } from "@/lib/shared/constants";
import { postJson, toErrorMessage } from "@/lib/client/api";
import { useHealth } from "./use-health";
import { SourceForm } from "./source-form";
import { Editor, type EditorOptions, type Trim } from "./editor";
import { ResultPanel } from "./result-panel";
import { IconAlert, IconCheck } from "./icons";

type Step = 1 | 2 | 3;

type AppError = { message: string; hint?: string; code?: string };

const STEPS: Array<{ step: Step; label: string }> = [
  { step: 1, label: "Elige el video" },
  { step: 2, label: "Recorta el momento" },
  { step: 3, label: "Descarga y comparte" },
];

function Stepper({ current }: { current: Step }) {
  return (
    <ol className="stepper" aria-label="Pasos para crear tu sticker">
      {STEPS.map((item, index) => {
        const state =
          item.step < current ? "done" : item.step === current ? "active" : "pending";
        return (
          <li key={item.step} className={`stepper-item is-${state}`}>
            <span className="stepper-dot">
              {state === "done" ? <IconCheck size={14} /> : item.step}
            </span>
            <span className="stepper-label">{item.label}</span>
            {index < STEPS.length - 1 ? (
              <span className="stepper-line" aria-hidden="true" />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export function Studio() {
  const { health, failed } = useHealth();
  const [step, setStep] = useState<Step>(1);
  const [asset, setAsset] = useState<PublicAsset | null>(null);
  const [trim, setTrim] = useState<Trim>({ start: 0, end: 3 });
  const [options, setOptions] = useState<EditorOptions>({
    focusX: 0.5,
    focusY: 0.5,
    mode: "cover",
    fps: 15,
  });
  const [result, setResult] = useState<ExportResult | null>(null);
  const [busy, setBusy] = useState<"resolve" | "upload" | null>(null);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const studioRef = useRef<HTMLDivElement>(null);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    studioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step]);

  function handleAsset(next: PublicAsset) {
    const end = Math.min(3, Math.max(0.4, next.duration), MAX_STICKER_DURATION);
    setAsset(next);
    setTrim({ start: 0, end });
    setResult(null);
    setError(null);
    setStep(2);
  }

  async function handleExport() {
    if (!asset || exporting) return;
    setExporting(true);
    setError(null);
    try {
      const data = await postJson<{ result: ExportResult }>("/api/export", {
        assetId: asset.id,
        start: trim.start,
        end: trim.end,
        focusX: options.focusX,
        focusY: options.focusY,
        mode: options.mode,
        fps: options.fps,
      });
      setResult(data.result);
      setStep(3);
    } catch (err) {
      setError(toErrorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  function reset() {
    setStep(1);
    setAsset(null);
    setResult(null);
    setTrim({ start: 0, end: 3 });
    setError(null);
  }

  return (
    <section id="estudio" className="studio-shell" ref={studioRef} aria-label="Creador de stickers">
      <div className="studio-glow" aria-hidden="true" />
      <div className="studio-inner">
        <Stepper current={step} />

        {step === 1 && error ? (
          <div className="alert alert-error studio-alert" role="alert">
            <IconAlert size={18} />
            <div>
              <strong>{error.message}</strong>
              {error.hint ? <p>{error.hint}</p> : null}
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <SourceForm
            health={health}
            healthFailed={failed}
            busy={busy}
            onBusy={setBusy}
            onAsset={handleAsset}
            onError={setError}
          />
        ) : null}

        {step === 2 && asset ? (
          <Editor
            asset={asset}
            trim={trim}
            onTrim={setTrim}
            options={options}
            onOptions={setOptions}
            exporting={exporting}
            error={error}
            onExport={() => void handleExport()}
            onBack={reset}
          />
        ) : null}

        {step === 3 && asset && result ? (
          <ResultPanel
            result={result}
            asset={asset}
            onReset={reset}
            onEdit={() => {
              setError(null);
              setStep(2);
            }}
          />
        ) : null}
      </div>
    </section>
  );
}
