import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  generateTaskUploadUrl,
  updateTaskAttachmentStatus,
  generateAlertUploadUrl,
  generateCaseUploadUrl,
} = vi.hoisted(() => ({
  generateTaskUploadUrl: vi.fn(),
  updateTaskAttachmentStatus: vi.fn(),
  generateAlertUploadUrl: vi.fn(),
  generateCaseUploadUrl: vi.fn(),
}));

vi.mock('@/types/generated/services/AlertsService', () => ({
  AlertsService: {
    generateUploadUrlApiV1AlertsAlertIdTimelineAttachmentsUploadUrlPost: generateAlertUploadUrl,
    updateAttachmentStatusApiV1AlertsAlertIdTimelineItemsItemIdStatusPatch: vi.fn(),
  },
}));

vi.mock('@/types/generated/services/CasesService', () => ({
  CasesService: {
    generateUploadUrlApiV1CasesCaseIdTimelineAttachmentsUploadUrlPost: generateCaseUploadUrl,
    updateAttachmentStatusApiV1CasesCaseIdTimelineItemsItemIdStatusPatch: vi.fn(),
  },
}));

vi.mock('@/types/generated/services/TasksService', () => ({
  TasksService: {
    generateUploadUrlApiV1TasksTaskIdTimelineAttachmentsUploadUrlPost: generateTaskUploadUrl,
    updateAttachmentStatusApiV1TasksTaskIdTimelineItemsItemIdStatusPatch: updateTaskAttachmentStatus,
  },
}));

vi.mock('./useAttachmentLimits', () => ({
  useAttachmentLimits: () => ({ limits: { max_upload_size_mb: 50, max_upload_size_bytes: 50 * 1024 * 1024 } }),
}));

vi.mock('magika', () => ({
  Magika: {
    create: vi.fn().mockResolvedValue({
      identifyBytes: vi.fn().mockResolvedValue({
        // Real magika JS shape: output carries a label, not a MIME type
        prediction: { output: { label: 'TXT' } },
      }),
    }),
  },
}));

import { ApiError } from '@/types/generated/core/ApiError';
import { queryKeys } from './queryKeys';
import { useFileUpload } from './useFileUpload';

class MockXMLHttpRequest {
  static lastInstance: MockXMLHttpRequest | null = null;

  public status = 200;
  public upload = {
    addEventListener: vi.fn((event: string, handler: (payload: ProgressEvent) => void) => {
      if (event === 'progress') {
        this.progressHandler = handler;
      }
    }),
  };

  private loadHandler?: () => void;
  private errorHandler?: () => void;
  private abortHandler?: () => void;
  private progressHandler?: (payload: ProgressEvent) => void;

  constructor() {
    MockXMLHttpRequest.lastInstance = this;
  }

  addEventListener(event: string, handler: () => void) {
    if (event === 'load') {
      this.loadHandler = handler;
    } else if (event === 'error') {
      this.errorHandler = handler;
    } else if (event === 'abort') {
      this.abortHandler = handler;
    }
  }

  open() {}

  setRequestHeader = vi.fn();

  send() {
    this.progressHandler?.({
      lengthComputable: true,
      loaded: 3,
      total: 3,
    } as ProgressEvent);
    this.loadHandler?.();
  }
}

function renderUpload() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const onSuccess = vi.fn();
  const { result } = renderHook(() => useFileUpload({ taskId: 42, onSuccess }), { wrapper });
  const file = new File(['abc'], 'report.txt', { type: 'text/plain' });
  Object.defineProperty(file, 'arrayBuffer', { value: async () => new Uint8Array([97, 98, 99]).buffer });
  return { queryClient, result, file, onSuccess };
}

function apiError(status: number, detail: string) {
  return new ApiError({ method: 'PATCH', url: '/status' }, {
    url: '/status', ok: false, status, statusText: 'Upload error', body: { detail },
  }, 'Upload error');
}

const busy = apiError(503, 'Authentication state is busy; retry the request');

describe('useFileUpload', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    generateTaskUploadUrl.mockResolvedValue({
      item_id: 'attachment-1',
      upload_url: 'https://uploads.example.test/presigned',
      storage_key: 'tasks/42/attachment-1/report.txt',
      expires_at: '2026-01-01T00:00:00Z',
      max_file_size: 1024,
    });
    updateTaskAttachmentStatus.mockResolvedValue({
      id: 42,
      title: 'Task',
      description: 'Task description',
      status: 'OPEN',
      priority: 'MEDIUM',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      created_by: 'analyst',
      assignee: 'analyst',
      timeline_items: [],
      tags: [],
      audit_logs: [],
      human_id: 'TSK-0000042',
    });
    generateAlertUploadUrl.mockResolvedValue(undefined);
    generateCaseUploadUrl.mockResolvedValue(undefined);

    vi.stubGlobal('XMLHttpRequest', MockXMLHttpRequest);
    vi.stubGlobal('crypto', {
      subtle: {
        digest: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3, 4]).buffer),
      },
    });
  });

  it('uses task attachment endpoints when taskId is provided', async () => {
    const { result, file } = renderUpload();
    await act(async () => {
      await result.current.uploadFile(file, {
        description: 'Collected from the affected endpoint',
        timestamp: '2026-07-12T14:30:00Z',
        tags: ['evidence', 'endpoint'],
      });
    });

    const { Magika } = await import('magika');
    expect(Magika.create).toHaveBeenCalledWith({
      modelURL: '/vendor/magika/standard_v3_3/model.json',
      modelConfigURL: '/vendor/magika/standard_v3_3/config.min.json',
    });
    expect(generateTaskUploadUrl).toHaveBeenCalledWith({
      taskId: 42,
      requestBody: {
        filename: 'report.txt',
        file_size: 3,
        mime_type: 'text/plain',
        description: 'Collected from the affected endpoint',
        timestamp: '2026-07-12T14:30:00Z',
        tags: ['evidence', 'endpoint'],
      },
    });
    expect(updateTaskAttachmentStatus).toHaveBeenCalledWith({
      taskId: 42,
      itemId: 'attachment-1',
      requestBody: {
        status: 'COMPLETE',
      },
    });
    expect(MockXMLHttpRequest.lastInstance?.setRequestHeader).toHaveBeenCalledWith('Content-Type', 'text/plain');
    expect(generateAlertUploadUrl).not.toHaveBeenCalled();
    expect(generateCaseUploadUrl).not.toHaveBeenCalled();
    expect(result.current.itemId).toBe('attachment-1');
    expect(result.current.error).toBeNull();
  });

  it('retries authentication contention at each API step without repeating the storage upload', async () => {
    vi.useFakeTimers();
    const send = vi.spyOn(MockXMLHttpRequest.prototype, 'send');
    generateTaskUploadUrl.mockRejectedValueOnce(busy);
    updateTaskAttachmentStatus.mockRejectedValueOnce(busy);
    const { result, file, onSuccess } = renderUpload();
    await act(async () => {
      const upload = result.current.uploadFile(file);
      await vi.advanceTimersByTimeAsync(2500);
      await upload;
    });
    expect(generateTaskUploadUrl).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledTimes(1);
    expect(updateTaskAttachmentStatus.mock.calls.map(([v]) => v.requestBody.status)).toEqual(['COMPLETE', 'COMPLETE']);
    expect(onSuccess).toHaveBeenCalledExactlyOnceWith('attachment-1');
  });

  it('lets the analyst retry completion on the same staged file after the automatic attempts', async () => {
    vi.useFakeTimers();
    for (let i = 0; i < 4; i++) updateTaskAttachmentStatus.mockRejectedValueOnce(busy);
    const { result, file, onSuccess } = renderUpload();
    await act(async () => {
      const upload = result.current.uploadFile(file);
      await vi.advanceTimersByTimeAsync(7500);
      await upload;
    });
    expect(result.current.error?.message).toContain('Retry');
    expect(onSuccess).not.toHaveBeenCalled();
    await act(() => result.current.uploadFile(file));
    expect(generateTaskUploadUrl).toHaveBeenCalledTimes(1);
    expect(updateTaskAttachmentStatus).toHaveBeenCalledTimes(5);
    for (const [request] of updateTaskAttachmentStatus.mock.calls) {
      expect(request).toMatchObject({ itemId: 'attachment-1', requestBody: { status: 'COMPLETE' } });
    }
    expect(onSuccess).toHaveBeenCalledExactlyOnceWith('attachment-1');
  });

  it('ends a staged upload if the analyst dismisses the retry', async () => {
    vi.useFakeTimers();
    for (let i = 0; i < 4; i++) updateTaskAttachmentStatus.mockRejectedValueOnce(busy);
    const { result, file } = renderUpload();
    await act(async () => {
      const upload = result.current.uploadFile(file);
      await vi.advanceTimersByTimeAsync(7500);
      await upload;
    });
    await act(async () => {
      result.current.reset();
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(updateTaskAttachmentStatus).toHaveBeenLastCalledWith({
      taskId: 42, itemId: 'attachment-1', requestBody: { status: 'FAILED' },
    });
    expect(result.current.itemId).toBeNull();
  });

  it('does not replay an ambiguous upload URL request', async () => {
    generateTaskUploadUrl.mockRejectedValueOnce(apiError(503, 'Storage unavailable'));
    const { result, file } = renderUpload();
    await act(() => result.current.uploadFile(file));
    expect(generateTaskUploadUrl).toHaveBeenCalledTimes(1);
    expect(updateTaskAttachmentStatus).not.toHaveBeenCalled();
    expect(result.current.error?.message).toBe('Storage unavailable');
  });

  it('publishes a real validation failure even if the failure status initially encounters contention', async () => {
    vi.useFakeTimers();
    const { result, file, queryClient } = renderUpload();
    const key = queryKeys.task.detail(42, { includeLinkedTimelines: true });
    queryClient.setQueryData(key, { timeline_items: { a: { upload_status: 'UPLOADING' } } });
    const failed = { timeline_items: { a: { upload_status: 'FAILED' } } };
    updateTaskAttachmentStatus.mockRejectedValueOnce(apiError(422, 'Cannot parse file'))
      .mockRejectedValueOnce(busy).mockResolvedValueOnce(failed);
    await act(async () => {
      const upload = result.current.uploadFile(file);
      await vi.advanceTimersByTimeAsync(1500);
      await upload;
    });
    expect(updateTaskAttachmentStatus.mock.calls.map(([v]) => v.requestBody.status)).toEqual(['COMPLETE', 'FAILED', 'FAILED']);
    expect(queryClient.getQueryData(key)).toEqual(failed);
    expect(result.current.error?.message).toBe('Cannot parse file');
  });
});
