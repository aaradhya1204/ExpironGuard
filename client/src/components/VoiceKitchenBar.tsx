import { useRef, useState } from "react";
import { useAiFeatures } from "@/hooks/use-ai";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Mic, MicOff, Send, Sparkles, Volume2 } from "lucide-react";

const SAMPLE_COMMANDS = [
  "I finished the bread and just opened the milk",
  "Moved bread to the freezer",
  "I ate the paneer",
];

export function VoiceKitchenBar() {
  const [transcript, setTranscript] = useState("");
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const { voiceCommand } = useAiFeatures();

  const speechSupported =
    typeof window !== "undefined" &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  const submitCommand = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    voiceCommand.mutate(clean, {
      onSuccess: () => {
        setTranscript("");
      },
    });
  };

  const toggleMic = () => {
    if (!speechSupported) return;

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event: any) => {
      const result = Array.from(event.results)
        .map((r: any) => r[0].transcript)
        .join(" ");
      setTranscript(result);
      if (event.results[event.results.length - 1]?.isFinal) {
        setIsListening(false);
        submitCommand(result);
      }
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    recognition.start();
  };

  return (
    <Card className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950 text-white border-0 shadow-lg space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              isListening
                ? "bg-red-500 animate-pulse text-white"
                : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
            }`}
          >
            <Volume2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-display font-bold text-base text-white flex items-center gap-1.5">
              Voice-First Kitchen Mode
              <span className="text-[10px] font-semibold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-400/20">
                Hands-Free
              </span>
            </h3>
            <p className="text-xs text-slate-300">
              Speak naturally to delete eaten items from purchase history or start Opened/Frozen timers.
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitCommand(transcript);
        }}
        className="flex gap-2"
      >
        <Button
          type="button"
          onClick={toggleMic}
          disabled={!speechSupported}
          variant={isListening ? "destructive" : "secondary"}
          className={
            isListening
              ? "shrink-0 animate-pulse"
              : "shrink-0 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold"
          }
          title={
            speechSupported
              ? "Tap to speak kitchen update"
              : "Browser speech mic unavailable — type or tap sample below"
          }
        >
          {isListening ? (
            <>
              <MicOff className="w-4 h-4 mr-1.5" />
              Listening...
            </>
          ) : (
            <>
              <Mic className="w-4 h-4 mr-1.5" />
              Speak
            </>
          )}
        </Button>

        <Input
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder='Say or type: "I finished the bread and just opened the milk"'
          className="bg-slate-800/80 border-slate-700 text-white placeholder:text-slate-400 focus-visible:ring-emerald-400"
        />

        <Button
          type="submit"
          disabled={voiceCommand.isPending || !transcript.trim()}
          className="shrink-0 bg-white text-slate-900 hover:bg-slate-100"
        >
          {voiceCommand.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </Button>
      </form>

      {/* Quick Tap Sample Voice Phrases */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-slate-400 flex items-center gap-1 mr-1">
          <Sparkles className="w-3 h-3 text-emerald-400" />
          Try:
        </span>
        {SAMPLE_COMMANDS.map((phrase) => (
          <button
            key={phrase}
            type="button"
            disabled={voiceCommand.isPending}
            onClick={() => submitCommand(phrase)}
            className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-2.5 py-1 rounded-full transition-colors"
          >
            “{phrase}”
          </button>
        ))}
      </div>

      {/* Execution Result Chips */}
      {voiceCommand.data && (
        <div className="flex flex-wrap gap-2 pt-1">
          {voiceCommand.data.actionsApplied.map((act, idx) => (
            <div
              key={idx}
              className={`text-xs px-3 py-1.5 rounded-lg border flex items-center gap-2 ${
                act.action === "unmatched"
                  ? "bg-amber-950/60 border-amber-700/60 text-amber-200"
                  : "bg-emerald-950/70 border-emerald-700/60 text-emerald-200"
              }`}
            >
              <span className="font-bold">{act.productName}:</span>
              <span>{act.detail}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
