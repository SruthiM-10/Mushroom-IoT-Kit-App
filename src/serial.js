export const USB_FILTERS = [
  { usbVendorId: 0x10c4 },
  { usbVendorId: 0x1a86 },
  { usbVendorId: 0x303a },
];
export class KitSerial {
  constructor(onDisconnect = () => {}) {
    this.onDisconnect = onDisconnect;
    this.buffer = "";
    this.pending = null;
  }
  async connect() {
    if (!globalThis.isSecureContext || !navigator.serial)
      throw new Error(
        "USB provisioning requires Chrome or Edge on HTTPS or localhost.",
      );
    this.port = await navigator.serial.requestPort({ filters: USB_FILTERS });
    await this.port.open({ baudRate: 115200 });
    this.reader = this.port.readable.getReader();
    this.writer = this.port.writable.getWriter();
    this.isOpen = true;
    this.readTask = this.readLoop();
    // Many ESP32 USB bridges reset on open. Allow boot before accepting commands.
    await new Promise((r) => setTimeout(r, 1800));
    if (!this.port?.readable || !this.isOpen)
      throw new Error("Kit disconnected during startup");
  }
  accept(chunk) {
    this.buffer += chunk;
    if (this.buffer.length > 20000) this.buffer = "";
    let end;
    while ((end = this.buffer.indexOf("\n")) !== -1) {
      const line = this.buffer.slice(0, end).trim();
      this.buffer = this.buffer.slice(end + 1);
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue;
      }
      if (!message || typeof message !== "object" || !this.pending) continue;
      if (message.status === "ERROR")
        this.pending?.reject(
          new Error(message.error || "Kit rejected configuration"),
        );
      else if (message.status === this.pending?.expected)
        this.pending.resolve(message);
    }
  }
  async readLoop() {
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { value, done } = await this.reader.read();
        if (done) break;
        this.accept(decoder.decode(value, { stream: true }));
      }
    } catch (e) {
      this.pending?.reject(new Error("USB connection lost: " + e.message));
    } finally {
      this.isOpen = false;
      this.pending?.reject(new Error("USB connection closed"));
      this.onDisconnect();
    }
  }
  async send(payload, expected, timeout = 15000) {
    if (!this.writer) throw new Error("Connect a kit first");
    if (this.pending) throw new Error("Another USB command is still running");
    let timer;
    const acknowledgment = new Promise((resolve, reject) => {
      this.pending = { expected, resolve, reject };
      timer = setTimeout(
        () =>
          reject(
            new Error(
              "No acknowledgment from kit. Check firmware and USB connection.",
            ),
          ),
        timeout,
      );
    });
    // Attach handlers before writing: disconnects may arrive during the write.
    const result = acknowledgment.finally(() => {
      clearTimeout(timer);
      this.pending = null;
    });
    const pending = this.pending;
    Promise.resolve()
      .then(() =>
        this.writer.write(
          new TextEncoder().encode(JSON.stringify(payload) + "\n"),
        ),
      )
      .catch(pending.reject);
    return result;
  }
  async close() {
    this.pending?.reject(new Error("USB connection closed"));
    if (this.reader) {
      await this.reader.cancel().catch(() => {});
      await this.readTask;
      this.reader.releaseLock();
      this.reader = null;
    }
    if (this.writer) {
      this.writer.releaseLock();
      this.writer = null;
    }
    if (this.port) {
      await this.port.close().catch(() => {});
      this.port = null;
    }
  }
}
