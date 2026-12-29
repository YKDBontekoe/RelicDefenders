// The bundled browser entry supports this overload. @types/qrcode also brings
// Node streams and process globals into the client via a triple-slash reference.
export declare function toDataURL(text: string, options: { width: number; margin: number }): Promise<string>;
