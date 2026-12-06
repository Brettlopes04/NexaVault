# NEXAVAULT — Storage & Deduplication Architecture

## 1. Storage Abstraction Layer

NEXAVAULT decoupled all file object operations behind the `StorageProvider` interface (`src/lib/storage/StorageProvider.ts`).

### Conceptual Methods:
- `upload(key, buffer, mimeType)`
- `download(key)`
- `delete(key)`
- `copy(sourceKey, destKey)`
- `move(sourceKey, destKey)`
- `getSignedUrl(key, operation, expiresInSeconds)`
- `createMultipartUpload(key, mimeType)`
- `getSignedPartUrl(key, uploadId, partNumber)`
- `completeMultipartUpload(key, uploadId, parts)`
- `abortMultipartUpload(key, uploadId)`

### Supported Adapters:
1. `S3StorageProvider`: Compatible with AWS S3, Cloudflare R2, Backblaze B2, MinIO.
2. `LocalStorageProvider`: Operates on local filesystem for zero-dependency local testing.

## 2. Content-Addressable Deduplication

When a user uploads a file:
1. NEXAVAULT calculates the cryptographic SHA-256 content hash of the payload.
2. The database checks if a `PhysicalObject` with that hash exists.
3. If it exists, the reference count (`refCount`) is incremented, and physical cloud upload is skipped.
4. If it does not exist, the binary payload is stored under `objects/xx/yy/[hash].[ext]` and a new `PhysicalObject` record is created.
5. User logical references (`FileItem`) point to the physical object ID, providing per-user deduplication while preventing cross-user data leaks.
