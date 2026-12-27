"use client";

import {trackExport} from "@/lib/site-events";

export type Delivered = {text:string; pack?:{extra:string; csv:string} | null};

export function saveFile(name:string, data:BlobPart) {
  trackExport(name.split(".").pop()!);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

export function handoff(doc:Delivered, client="") {
  return (client ? client+"\n" : "")+"建站需求书 · AI 生成，请复核后交付\n\n"+doc.text+(doc.pack?"\n\n"+doc.pack.extra:"");
}

export default function Delivery({doc,zh,client=""}:{doc:Delivered;zh:boolean;client?:string}) {
  const text=handoff(doc,client);
  function print() {
    const frame=document.createElement("iframe");
    frame.style.cssText="position:fixed;width:0;height:0;border:0";
    document.body.append(frame);
    const page=frame.contentDocument!;
    page.title="建站需求书";
    const style=page.createElement("style");
    style.textContent="@page{size:A4;margin:20mm}body{font:11pt/1.65 sans-serif;color:#17262c;overflow-wrap:anywhere}h2{color:#0b5d4e;break-after:avoid}h2:not(:first-child){break-before:page}p{white-space:pre-wrap;break-inside:avoid}";
    page.head.append(style);
    for(const [i,line] of text.split(/\n\n/).entries()){
      const el=page.createElement(!i||/^附件[一二三]/.test(line)?"h2":"p");
      el.textContent=line;
      page.body.append(el);
    }
    frame.contentWindow!.onafterprint=()=>frame.remove();
    frame.contentWindow!.print();
    setTimeout(()=>frame.remove(),60000);
  }
  return <>
    {doc.pack && <details><summary>{zh?"查看开发范围、三家比价和验收清单":"Review scope, comparison and acceptance sheets"}</summary>
      <div className="proposal-doc" style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{doc.pack.extra}</div></details>}
    <div className="proposal-doc-actions">
      <button type="button" className="btn btn-secondary" onClick={()=>saveFile("proposal.txt",doc.pack?text:doc.text)}>{zh?"下载 TXT":"Download TXT"}</button>
      {doc.pack && <>
        <button type="button" className="btn btn-secondary" onClick={()=>saveFile("quotes.csv","\uFEFF"+doc.pack!.csv)}>{zh?"比价与验收表 CSV":"Comparison & acceptance CSV"}</button>
        <button type="button" className="btn btn-secondary" onClick={print}>{zh?"打印 / 保存为 PDF":"Print / Save as PDF"}</button>
      </>}
    </div>
  </>;
}
