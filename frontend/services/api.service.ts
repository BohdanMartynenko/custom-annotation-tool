import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { timeout, catchError } from 'rxjs/operators';
import { API_BASE_URL } from '../constants';
import { FeedbackRequest, FeedbackResponse } from '../models/annotation.model';

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private readonly API_BASE_URL = API_BASE_URL;

  constructor(private readonly http: HttpClient) {}

  createDatasetFromThread(
    threadId: string,
    includeSystemPrompts = false,
    customDatasetName?: string
  ): Observable<{
    success: boolean;
    datasetName: string;
    exampleCount: number;
  }> {
    if (!threadId || threadId.trim().length === 0) {
      throw new Error('threadId is required');
    }

    const payload: {
      includeSystemPrompts: boolean;
      datasetName?: string;
    } = {
      includeSystemPrompts
    };

    if (customDatasetName?.trim()) {
      payload.datasetName = customDatasetName.trim();
    }

    return this.http.post<{
      success: boolean;
      datasetName: string;
      exampleCount: number;
    }>(`${this.API_BASE_URL}/groups/${threadId}/dataset`, payload);
  }

  createDatasetFromSingleTurn(
    runId: string,
    includeSystemPrompts = false,
    customDatasetName?: string
  ): Observable<{
    success: boolean;
    datasetName: string;
    exampleCount: number;
  }> {
    if (!runId || runId.trim().length === 0) {
      throw new Error('runId is required');
    }

    const payload: {
      includeSystemPrompts: boolean;
      datasetName?: string;
    } = {
      includeSystemPrompts
    };

    if (customDatasetName?.trim()) {
      payload.datasetName = customDatasetName.trim();
    }

    return this.http.post<{
      success: boolean;
      datasetName: string;
      exampleCount: number;
    }>(`${this.API_BASE_URL}/groups/turn/${runId}/dataset`, payload);
  }

  /**
   * Submit binary feedback (good=1, bad=0) + optional comment to LangSmith
   */
  submitFeedback(feedback: FeedbackRequest): Observable<FeedbackResponse> {
    if (!feedback.runId || !feedback.runId.trim()) {
      throw new Error('runId is required');
    }

    if (!feedback.quality || !['good', 'bad'].includes(feedback.quality)) {
      throw new Error('quality must be "good" or "bad"');
    }

    return this.http.post<FeedbackResponse>(
      `${this.API_BASE_URL}/feedback`,
      feedback
    ).pipe(
      timeout(5000),  // 5 second timeout
      catchError(error => {
        console.error('Feedback submission failed:', error);
        return throwError(() => new Error('Failed to submit feedback to LangSmith'));
      })
    );
  }
}

