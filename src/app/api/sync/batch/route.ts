import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const { actions } = body; // Array of OfflineAction

    if (!Array.isArray(actions) || actions.length === 0) {
      return NextResponse.json({ error: 'Actions array is required' }, { status: 400 });
    }

    const results = [];

    for (const act of actions) {
      const { id, type, payload, idempotencyKey, createdAt } = act;

      // 1. Idempotency Check: check if execution already exists
      const existingExec = await prisma.automationExecution.findUnique({
        where: { idempotencyKey: idempotencyKey || id },
      }).catch(() => null);

      if (existingExec && existingExec.status === 'COMPLETED') {
        results.push({
          actionId: id,
          status: 'COMPLETED',
          message: 'Idempotent duplicate already executed previously.',
        });
        continue;
      }

      // 2. Concurrency Conflict Detection:
      // If action targets an existing file, check if server file was updated AFTER action was queued
      if (payload?.fileId) {
        const currentFile = await prisma.fileItem.findFirst({
          where: { id: payload.fileId, userId: user.userId },
        });

        if (currentFile && createdAt) {
          const fileUpdatedTime = currentFile.updatedAt.getTime();
          if (fileUpdatedTime > createdAt) {
            results.push({
              actionId: id,
              status: 'CONFLICT',
              conflictType: 'FILE_MODIFIED',
              serverItem: {
                id: currentFile.id,
                name: currentFile.name,
                updatedAt: currentFile.updatedAt.toISOString(),
                size: Number(currentFile.size),
              },
              message: `Conflict detected: "${currentFile.name}" was modified on the server while offline.`,
            });
            continue;
          }
        }
      }

      // If action targets an existing note, check expectedVersion or server lastEditedAt
      if (payload?.noteId) {
        const currentNote = await prisma.noteItem.findFirst({
          where: { id: payload.noteId, userId: user.userId },
        });

        if (currentNote) {
          const hasConflict = payload.expectedVersion !== undefined
            ? payload.expectedVersion < currentNote.version
            : (createdAt && currentNote.lastEditedAt.getTime() > createdAt);

          if (hasConflict) {
            let parsedContent = {};
            try { parsedContent = JSON.parse(currentNote.content); } catch {}
            results.push({
              actionId: id,
              status: 'CONFLICT',
              conflictType: 'CONCURRENT_EDIT',
              serverItem: {
                id: currentNote.id,
                title: currentNote.title,
                version: currentNote.version,
                updatedAt: currentNote.updatedAt.toISOString(),
                lastEditedAt: currentNote.lastEditedAt.toISOString(),
                content: parsedContent,
                tags: JSON.parse(currentNote.tags || '[]'),
              },
              message: `Conflict detected: Note "${currentNote.title}" was modified on the server (v${currentNote.version}).`,
            });
            continue;
          }
        }
      }

      // 3. Process Action
      try {
        if (type === 'RENAME_FILE' && payload?.fileId && payload?.newName) {
          await prisma.fileItem.update({
            where: { id: payload.fileId, userId: user.userId },
            data: { name: payload.newName.trim() },
          });
          results.push({ actionId: id, status: 'COMPLETED' });
        } else if (type === 'MOVE_FILE' && payload?.fileId) {
          await prisma.fileItem.update({
            where: { id: payload.fileId, userId: user.userId },
            data: { folderId: payload.targetFolderId || null },
          });
          results.push({ actionId: id, status: 'COMPLETED' });
        } else if (type === 'APPLY_TAG' && payload?.fileId && payload?.tag) {
          const file = await prisma.fileItem.findFirst({
            where: { id: payload.fileId, userId: user.userId },
          });
          if (file) {
            const currentTags = file.tags ? file.tags.split(',').map((t) => t.trim()) : [];
            if (!currentTags.includes(payload.tag)) {
              currentTags.push(payload.tag);
              await prisma.fileItem.update({
                where: { id: file.id },
                data: { tags: currentTags.join(', ') },
              });
            }
          }
          results.push({ actionId: id, status: 'COMPLETED' });
        } else if (type === 'DELETE_FILE' && payload?.fileId) {
          await prisma.fileItem.update({
            where: { id: payload.fileId, userId: user.userId },
            data: { deletedAt: new Date() },
          });
          results.push({ actionId: id, status: 'COMPLETED' });
        } else if (type === 'CREATE_FOLDER' && payload?.name) {
          const folder = await prisma.folder.create({
            data: {
              name: payload.name.trim(),
              userId: user.userId,
              parentId: payload.parentId || null,
            },
          });
          results.push({ actionId: id, status: 'COMPLETED', createdFolderId: folder.id });
        } else if (type === 'CREATE_VAULT_ITEM' && payload?.title && payload?.encryptedData) {
          // Zero-knowledge vault item created offline
          await prisma.vaultItem.create({
            data: {
              userId: user.userId,
              title: payload.title,
              category: payload.category || 'LOGIN',
              encryptedData: payload.encryptedData,
              iv: payload.iv,
              isFavorite: !!payload.isFavorite,
            },
          });
          results.push({ actionId: id, status: 'COMPLETED' });
        } else if (type === 'SAVE_NOTE' && payload) {
          const noteId = payload.noteId || payload.id;
          const existing = noteId
            ? await prisma.noteItem.findFirst({ where: { id: noteId, userId: user.userId } })
            : null;

          const content = payload.content;
          const contentJson = content ? JSON.stringify(content) : '{}';
          const plainText = payload.plainText || content?.plainText || '';
          const hasHandwriting = (content?.drawings && content.drawings.length > 0) || payload.type === 'HANDWRITING';
          const hasAudio = (content?.audioRecordings && content.audioRecordings.length > 0) || payload.type === 'AUDIO';
          const hasPdf = !!content?.pdfDocument?.fileId || payload.type === 'PDF_ANNOTATION';
          const hasAttachments = content?.attachments && content.attachments.length > 0;

          let targetNote;
          let newVersionNumber = 1;

          if (existing) {
            newVersionNumber = existing.version + 1;
            targetNote = await prisma.noteItem.update({
              where: { id: existing.id },
              data: {
                title: payload.title !== undefined ? payload.title : existing.title,
                content: contentJson,
                plainText,
                folderId: payload.folderId !== undefined ? payload.folderId : existing.folderId,
                color: payload.color || existing.color,
                type: payload.type || existing.type,
                tags: payload.tags ? JSON.stringify(payload.tags) : existing.tags,
                isPinned: payload.isPinned !== undefined ? !!payload.isPinned : existing.isPinned,
                isFavorite: payload.isFavorite !== undefined ? !!payload.isFavorite : existing.isFavorite,
                isArchived: payload.isArchived !== undefined ? !!payload.isArchived : existing.isArchived,
                hasHandwriting,
                hasAudio,
                hasPdf,
                hasAttachments,
                version: newVersionNumber,
                lastEditedAt: new Date(),
              },
            });
          } else {
            targetNote = await prisma.noteItem.create({
              data: {
                id: noteId || undefined,
                userId: user.userId,
                title: payload.title || 'Untitled Note',
                content: contentJson,
                plainText,
                folderId: payload.folderId || null,
                color: payload.color || 'default',
                type: payload.type || 'RICH_TEXT',
                tags: payload.tags ? JSON.stringify(payload.tags) : '[]',
                isPinned: !!payload.isPinned,
                isFavorite: !!payload.isFavorite,
                isArchived: !!payload.isArchived,
                hasHandwriting,
                hasAudio,
                hasPdf,
                hasAttachments,
                version: 1,
                lastEditedAt: new Date(),
              },
            });
          }

          // Record auditable version snapshot
          await prisma.noteVersion.create({
            data: {
              noteId: targetNote.id,
              version: targetNote.version,
              title: targetNote.title,
              content: targetNote.content,
              summary: payload.snapshotSummary || (existing ? 'Offline synced changes' : 'Created note offline'),
              changeSource: payload.changeSource || 'OFFLINE_SYNC',
              authorId: user.userId,
            },
          });

          // Enforce retention policy: prune excess AUTO_SAVE versions if > 50
          const versionCount = await prisma.noteVersion.count({ where: { noteId: targetNote.id } });
          if (versionCount > 50) {
            const oldAutoVersions = await prisma.noteVersion.findMany({
              where: { noteId: targetNote.id, changeSource: 'AUTO_SAVE' },
              orderBy: { version: 'asc' },
              take: versionCount - 50,
            });
            if (oldAutoVersions.length > 0) {
              await prisma.noteVersion.deleteMany({
                where: { id: { in: oldAutoVersions.map((v) => v.id) } },
              });
            }
          }

          results.push({ actionId: id, status: 'COMPLETED', noteId: targetNote.id, version: targetNote.version });
        } else if (type === 'DELETE_NOTE' && payload?.noteId) {
          await prisma.noteItem.update({
            where: { id: payload.noteId, userId: user.userId },
            data: { deletedAt: new Date() },
          });
          results.push({ actionId: id, status: 'COMPLETED' });
        } else {
          results.push({ actionId: id, status: 'COMPLETED', message: 'Handled.' });
        }

        // Persist idempotency execution record
        if (idempotencyKey || id) {
          const rule = (await prisma.automationRule.findFirst({ where: { userId: user.userId } }))
            || (await prisma.automationRule.findFirst())
            || (await prisma.automationRule.create({
              data: {
                userId: user.userId,
                name: 'Sync Execution Logger',
                trigger: 'SYNC_ACTION',
                conditions: '[]',
                actions: '[]',
              },
            }));

          await prisma.automationExecution.create({
            data: {
              userId: user.userId,
              ruleId: rule.id,
              status: 'COMPLETED',
              triggerEvent: type,
              idempotencyKey: idempotencyKey || id,
            },
          }).catch(() => null);
        }
      } catch (err: any) {
        results.push({ actionId: id, status: 'FAILED', error: err.message });
      }
    }

    return NextResponse.json({ success: true, results });
  } catch (err: any) {
    if (err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message || 'Batch sync failed' }, { status: 500 });
  }
}
