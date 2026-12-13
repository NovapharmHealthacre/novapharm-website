"use client";

import { useState } from "react";
import { ArrowRight } from "@/components/icons";
import { capabilities } from "@/data/site";

export function CapabilityExplorer() {
  const [activeId, setActiveId] = useState(capabilities[0]?.id ?? "");
  if (!capabilities.length) return null;

  return (
    <div className="capability-explorer">
      <div className="capability-explorer__nav" role="tablist" aria-orientation="vertical" aria-label="Advisory capabilities">
        {capabilities.map((capability, index) => (
          <button
            type="button"
            key={capability.id}
            role="tab"
            id={`tab-${capability.id}`}
            aria-controls={`panel-${capability.id}`}
            aria-selected={activeId === capability.id}
            tabIndex={activeId === capability.id ? 0 : -1}
            onClick={() => setActiveId(capability.id)}
            onKeyDown={(event) => {
              const count = capabilities.length;
              const next = event.key === "Home" ? 0 : event.key === "End" ? count - 1
                : event.key === "ArrowUp" ? (index + count - 1) % count
                : event.key === "ArrowDown" ? (index + 1) % count : -1;
              const destination = capabilities[next];
              if (!destination) return;
              event.preventDefault();
              setActiveId(destination.id);
              document.getElementById(`tab-${destination.id}`)?.focus();
            }}
          >
            <span>{capability.index}</span>
            <strong>{capability.title}</strong>
            <ArrowRight />
          </button>
        ))}
      </div>

      <div className="capability-explorer__panel-wrap">
        {capabilities.map((item) => (
          <div
            className="capability-explorer__panel"
            key={item.id}
            role="tabpanel"
            id={`panel-${item.id}`}
            aria-labelledby={`tab-${item.id}`}
            hidden={item.id !== activeId}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: this tabpanel has no focusable descendants and must be reachable after the selected tab.
            tabIndex={0}
          >
            <p className="capability-explorer__number">{item.index}</p>
            <h3>{item.title}</h3>
            <p className="capability-explorer__short">{item.short}</p>
            <p>{item.statement}</p>
            <div className="capability-explorer__detail">
              <div>
                <h4>Questions we help answer</h4>
                <ul>
                  {item.questions.map((question) => <li key={question}>{question}</li>)}
                </ul>
              </div>
              <div>
                <h4>Typical outputs</h4>
                <ul>
                  {item.deliverables.map((deliverable) => <li key={deliverable}>{deliverable}</li>)}
                </ul>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
