"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { track } from "@/lib/site-events";
import GeoConsultForm from "./GeoConsultForm";

type Props = { source: string; label: string; launch?: boolean; website?: string; issues?: string[] };

export default function HelpButton({ source, label, launch, website, issues }: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="helpLink" onClick={() => {
      track("consult_open", { source });
      setOpen(true);
    }}>{label} <span aria-hidden="true">↗</span></button>
    {open && createPortal(
      <dialog className="helpDialog" aria-label="Request expert help" ref={el => {
        if (el && !el.open) el.showModal();
      }} onClose={() => setOpen(false)}>
        <div className="helpHead"><h2>How can we help?</h2>
          <button type="button" aria-label="Close" onClick={e => e.currentTarget.closest("dialog")?.close()}>×</button>
        </div>
        <GeoConsultForm zh={false} source={source} launch={launch} auditedUrl={website} issues={issues} />
      </dialog>, document.body
    )}
  </>;
}
