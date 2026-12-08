export interface MultipartPart {
  ETag: string;
  PartNumber: number;
}

export interface ObjectMetadata {
  size: number;
  mimeType?: string;
  updatedAt?: Date;
}

export interface StorageProvider {
  /** Upload a file buffer directly to storage */
  upload(key: string, buffer: Buffer, mimeType: string): Promise<void>;

  /** Download object buffer from storage */
  download(key: string): Promise<Buffer>;

  /** Read an inclusive byte range [start, endInclusive] from storage */
  readRange(key: string, start: number, endInclusive: number): Promise<Buffer>;

  /** Delete an object from storage */
  delete(key: string): Promise<void>;

  /** Copy object from source key to destination key */
  copy(sourceKey: string, destKey: string): Promise<void>;

  /** Move object from source key to destination key */
  move(sourceKey: string, destKey: string): Promise<void>;

  /** Get a presigned URL for direct client upload or download */
  getSignedUrl(key: string, operation: 'read' | 'write', expiresInSeconds?: number): Promise<string>;

  /** Initiate a multipart upload session for large files */
  createMultipartUpload(key: string, mimeType: string): Promise<{ uploadId: string; key: string }>;

  /** Get a presigned upload URL for a specific part in a multipart upload */
  getSignedPartUrl(key: string, uploadId: string, partNumber: number): Promise<string>;

  /** Complete a multipart upload session */
  completeMultipartUpload(key: string, uploadId: string, parts: MultipartPart[]): Promise<void>;

  /** Abort a multipart upload session */
  abortMultipartUpload(key: string, uploadId: string): Promise<void>;

  /** Check if an object exists in storage */
  exists(key: string): Promise<boolean>;

  /** Get object metadata (size, mimeType, updatedAt) */
  getMetadata(key: string): Promise<ObjectMetadata>;
}
