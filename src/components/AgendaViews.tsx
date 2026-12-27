import { useState } from "react";
import {
  Bell,
  Check,
  FileText,
  Phone,
  Plus,
  Trash2,
  UserRound,
  Volume2,
} from "lucide-react";
import type {
  ContactItem,
  NoteItem,
  ReminderItem,
  TaskItem,
} from "../types/assistant";

interface TasksViewProps {
  tasks: TaskItem[];
  onAdd: (title: string, dueTime: string, priority: TaskItem["priority"]) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onReadAloud: () => void;
}

export function TasksView({
  tasks,
  onAdd,
  onToggle,
  onDelete,
  onReadAloud,
}: TasksViewProps) {
  const [title, setTitle] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [priority, setPriority] = useState<TaskItem["priority"]>("medium");
  const [filter, setFilter] = useState<"all" | "pending" | "completed">("all");

  const filtered = tasks.filter((t) =>
    filter === "all" ? true : filter === "pending" ? !t.completed : t.completed
  );

  const pendingCount = tasks.filter((t) => !t.completed).length;
  const completedCount = tasks.filter((t) => t.completed).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAdd(title.trim(), dueTime.trim(), priority);
    setTitle("");
    setDueTime("");
    setPriority("medium");
  };

  return (
    <div className="max-w-3xl mx-auto w-full px-5 sm:px-8 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6DFD8] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#211B1E] tracking-tight">
            Tasks
          </h1>
          <p className="text-sm text-[#6B5E63] mt-1 tabular-nums">
            {pendingCount} pending · {completedCount} completed
          </p>
        </div>
        <button
          type="button"
          onClick={onReadAloud}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-[#E6DFD8] bg-white text-[#211B1E] hover:bg-[#F7ECEF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Volume2 className="w-4 h-4 text-[#A63D5C]" />
          Read Today&apos;s Tasks
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col sm:flex-row gap-2.5 bg-white border border-[#E6DFD8] rounded-xl p-3"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="নতুন কাজ লিখুন (e.g., মাকে ফোন করা)"
          className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] placeholder:text-[#8E7F85] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
        />
        <input
          type="text"
          value={dueTime}
          onChange={(e) => setDueTime(e.target.value)}
          placeholder="সময় (e.g., আজ ৫:০০)"
          className="sm:w-36 px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] placeholder:text-[#8E7F85] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
        />
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskItem["priority"])}
          className="sm:w-28 px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
          aria-label="Priority"
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#A63D5C] text-white text-sm font-medium hover:bg-[#8E324D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </form>

      <div className="flex items-center gap-1 p-1 bg-[#EFEAE5] rounded-lg w-fit">
        {(["all", "pending", "completed"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer ${
              filter === tab
                ? "bg-white text-[#211B1E]"
                : "text-[#6B5E63] hover:text-[#211B1E]"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="py-14 text-center border border-dashed border-[#DFD6CE] rounded-xl bg-white/60">
          <p className="text-sm font-medium text-[#211B1E]">
            এখানে কোনো কাজ নেই, Aziz Sir।
          </p>
          <p className="text-xs text-[#6B5E63] mt-1">
            Add a task above or ask Tanisha by voice.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#EBE4DE] bg-white border border-[#E6DFD8] rounded-xl overflow-hidden">
          {filtered.map((task) => (
            <li
              key={task.id}
              className="flex items-center gap-3.5 px-4 py-3.5 hover:bg-[#FBF9F7] transition-colors"
            >
              <button
                type="button"
                onClick={() => onToggle(task.id)}
                aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  task.completed
                    ? "bg-[#A63D5C] border-[#A63D5C] text-white"
                    : "border-[#CBBEC2] hover:border-[#A63D5C]"
                }`}
              >
                {task.completed && <Check className="w-3.5 h-3.5" />}
              </button>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm font-medium ${
                    task.completed
                      ? "line-through text-[#9A8D92]"
                      : "text-[#211B1E]"
                  }`}
                >
                  {task.title}
                </p>
                <p className="text-xs text-[#6B5E63] mt-0.5 tabular-nums">
                  <span
                    className={
                      task.priority === "high"
                        ? "text-[#B42318] font-medium"
                        : task.priority === "medium"
                        ? "text-[#9A6012]"
                        : "text-[#6B5E63]"
                    }
                  >
                    {task.priority === "high"
                      ? "High priority"
                      : task.priority === "medium"
                      ? "Medium"
                      : "Low"}
                  </span>
                  {task.dueTime ? ` · ${task.dueTime}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDelete(task.id)}
                aria-label={`Delete ${task.title}`}
                className="p-2 rounded-lg text-[#8E7F85] hover:text-[#B42318] hover:bg-[#FDF2F2] transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface RemindersViewProps {
  reminders: ReminderItem[];
  onAdd: (title: string, triggerAt: string, note: string) => void;
  onDismiss: (id: string) => void;
  onDelete: (id: string) => void;
}

export function RemindersView({
  reminders,
  onAdd,
  onDismiss,
  onDelete,
}: RemindersViewProps) {
  const defaultLocal = new Date(Date.now() + 30 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const defaultValue = `${defaultLocal.getFullYear()}-${pad(
    defaultLocal.getMonth() + 1
  )}-${pad(defaultLocal.getDate())}T${pad(defaultLocal.getHours())}:${pad(
    defaultLocal.getMinutes()
  )}`;

  const [title, setTitle] = useState("");
  const [triggerAt, setTriggerAt] = useState(defaultValue);
  const [note, setNote] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !triggerAt) return;
    onAdd(title.trim(), new Date(triggerAt).toISOString(), note.trim());
    setTitle("");
    setNote("");
  };

  const active = reminders.filter((r) => !r.dismissed);
  const dismissed = reminders.filter((r) => r.dismissed);

  return (
    <div className="max-w-3xl mx-auto w-full px-5 sm:px-8 py-6 space-y-6">
      <div className="border-b border-[#E6DFD8] pb-4">
        <h1 className="text-2xl font-semibold text-[#211B1E] tracking-tight">
          Reminders
        </h1>
        <p className="text-sm text-[#6B5E63] mt-1 tabular-nums">
          {active.length} active · Tanisha chimes and notifies when a reminder is due
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 bg-white border border-[#E6DFD8] rounded-xl p-4"
      >
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="কী মনে করিয়ে দেবো, Aziz Sir?"
            className="px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] placeholder:text-[#8E7F85] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
          />
          <input
            type="datetime-local"
            value={triggerAt}
            onChange={(e) => setTriggerAt(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note"
            className="flex-1 px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] placeholder:text-[#8E7F85] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#A63D5C] text-white text-sm font-medium hover:bg-[#8E324D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Set Reminder
          </button>
        </div>
      </form>

      {active.length === 0 ? (
        <div className="py-14 text-center border border-dashed border-[#DFD6CE] rounded-xl bg-white/60">
          <Bell className="w-5 h-5 text-[#A63D5C] mx-auto mb-2 opacity-70" />
          <p className="text-sm font-medium text-[#211B1E]">
            কোনো সক্রিয় রিমাইন্ডার নেই।
          </p>
          <p className="text-xs text-[#6B5E63] mt-1">
            Tell Tanisha &ldquo;১৫ মিনিট পর পানি খাওয়ার কথা মনে করিয়ে দিও&rdquo;
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#EBE4DE] bg-white border border-[#E6DFD8] rounded-xl overflow-hidden">
          {active.map((rem) => {
            const d = new Date(rem.triggerAt);
            const timeLabel = isNaN(d.getTime())
              ? rem.triggerAt
              : d.toLocaleString("en-GB", {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                });
            return (
              <li
                key={rem.id}
                className="flex items-start justify-between gap-4 px-4 py-3.5 hover:bg-[#FBF9F7]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#211B1E]">
                    {rem.title}
                  </p>
                  <p className="text-xs text-[#6B5E63] mt-0.5 tabular-nums">
                    {timeLabel}
                    {rem.fired ? " · Due now" : ""}
                    {rem.note ? ` · ${rem.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onDismiss(rem.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E6DFD8] text-[#211B1E] hover:bg-[#F7ECEF] transition-colors cursor-pointer"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(rem.id)}
                    aria-label={`Delete ${rem.title}`}
                    className="p-1.5 rounded-lg text-[#8E7F85] hover:text-[#B42318] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {dismissed.length > 0 && (
        <div className="space-y-2 pt-2">
          <p className="text-xs font-medium text-[#6B5E63]">Dismissed</p>
          <ul className="divide-y divide-[#EBE4DE] bg-white/70 border border-[#E6DFD8] rounded-xl overflow-hidden">
            {dismissed.map((rem) => (
              <li
                key={rem.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs text-[#8E7F85]"
              >
                <span className="line-through">{rem.title}</span>
                <button
                  type="button"
                  onClick={() => onDelete(rem.id)}
                  className="hover:text-[#B42318] cursor-pointer"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

interface NotesViewProps {
  notes: NoteItem[];
  onAdd: (title: string, content: string) => void;
  onDelete: (id: string) => void;
}

export function NotesView({ notes, onAdd, onDelete }: NotesViewProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    onAdd(title.trim() || "Personal Note", content.trim());
    setTitle("");
    setContent("");
  };

  return (
    <div className="max-w-3xl mx-auto w-full px-5 sm:px-8 py-6 space-y-6">
      <div className="border-b border-[#E6DFD8] pb-4">
        <h1 className="text-2xl font-semibold text-[#211B1E] tracking-tight">
          Notes & Memory
        </h1>
        <p className="text-sm text-[#6B5E63] mt-1">
          Personal details Tanisha remembers during your conversations
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 bg-white border border-[#E6DFD8] rounded-xl p-4"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Note title"
          className="w-full px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] placeholder:text-[#8E7F85] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
        />
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={3}
          placeholder="এখানে যা লিখবেন বা তানিশাকে মনে রাখতে বলবেন, সে তা সংরক্ষণ করবে..."
          className="w-full px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] placeholder:text-[#8E7F85] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30 resize-none"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A63D5C] text-white text-sm font-medium hover:bg-[#8E324D] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Save Note
          </button>
        </div>
      </form>

      {notes.length === 0 ? (
        <div className="py-14 text-center border border-dashed border-[#DFD6CE] rounded-xl bg-white/60">
          <FileText className="w-5 h-5 text-[#A63D5C] mx-auto mb-2 opacity-70" />
          <p className="text-sm font-medium text-[#211B1E]">কোনো নোট নেই।</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {notes.map((note) => (
            <div
              key={note.id}
              className="bg-white border border-[#E6DFD8] rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="text-sm font-semibold text-[#211B1E]">
                  {note.title}
                </h3>
                <p className="text-sm text-[#4F4449] mt-1.5 whitespace-pre-wrap leading-relaxed">
                  {note.content}
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#F0EAE4] text-xs text-[#6B5E63] tabular-nums">
                <span>
                  {new Date(note.updatedAt).toLocaleDateString("en-GB", {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => onDelete(note.id)}
                  className="hover:text-[#B42318] transition-colors cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface ContactsViewProps {
  contacts: ContactItem[];
  onAdd: (name: string, phone: string, aliases: string) => void;
  onDelete: (id: string) => void;
}

export function ContactsView({ contacts, onAdd, onDelete }: ContactsViewProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [aliases, setAliases] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    onAdd(name.trim(), phone.trim(), aliases.trim());
    setName("");
    setPhone("");
    setAliases("");
  };

  return (
    <div className="max-w-3xl mx-auto w-full px-5 sm:px-8 py-6 space-y-6">
      <div className="border-b border-[#E6DFD8] pb-4">
        <h1 className="text-2xl font-semibold text-[#211B1E] tracking-tight">
          Contacts
        </h1>
        <p className="text-sm text-[#6B5E63] mt-1">
          Save numbers once so you can tell Tanisha &ldquo;মাকে কল দাও&rdquo; or &ldquo;মাকে WhatsApp-এ মেসেজ পাঠাও&rdquo;
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 bg-white border border-[#E6DFD8] rounded-xl p-4"
      >
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (e.g., Ma)"
            className="px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] placeholder:text-[#8E7F85] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone (+8801...)"
            className="px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] tabular-nums placeholder:text-[#8E7F85] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={aliases}
            onChange={(e) => setAliases(e.target.value)}
            placeholder="Nicknames / Bangla alias (e.g., মা, Ammu, Mom)"
            className="flex-1 px-3 py-2 rounded-lg bg-[#F8F5F2] text-sm text-[#211B1E] placeholder:text-[#8E7F85] focus:outline-none focus:ring-2 focus:ring-[#A63D5C]/30"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#A63D5C] text-white text-sm font-medium hover:bg-[#8E324D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Save Contact
          </button>
        </div>
      </form>

      {contacts.length === 0 ? (
        <div className="py-14 text-center border border-dashed border-[#DFD6CE] rounded-xl bg-white/60">
          <UserRound className="w-5 h-5 text-[#A63D5C] mx-auto mb-2 opacity-70" />
          <p className="text-sm font-medium text-[#211B1E]">
            কোনো কন্টাক্ট সেভ করা নেই।
          </p>
          <p className="text-xs text-[#6B5E63] mt-1">
            Add important contacts so Tanisha can dial or open WhatsApp directly.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#EBE4DE] bg-white border border-[#E6DFD8] rounded-xl overflow-hidden">
          {contacts.map((c) => {
            const digits = c.phone.replace(/[^\d+]/g, "");
            const waDigits = c.phone.replace(/[^\d]/g, "");
            return (
              <li
                key={c.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#FBF9F7]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#211B1E]">{c.name}</p>
                  <p className="text-xs text-[#6B5E63] tabular-nums mt-0.5">
                    {c.phone}
                    {c.aliases ? ` · ${c.aliases}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={`tel:${digits}`}
                    aria-label={`Call ${c.name}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-medium hover:bg-[#15803D] transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call
                  </a>
                  <a
                    href={`https://wa.me/${waDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-lg border border-[#E6DFD8] text-xs font-medium text-[#211B1E] hover:bg-[#F7ECEF] transition-colors"
                  >
                    WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => onDelete(c.id)}
                    aria-label={`Delete ${c.name}`}
                    className="p-1.5 rounded-lg text-[#8E7F85] hover:text-[#B42318] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
