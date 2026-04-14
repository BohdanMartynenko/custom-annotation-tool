import { Component, EventEmitter, Output, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

@Component({
  selector: 'app-dataset-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatCheckboxModule,
    MatSelectModule,
    MatFormFieldModule,
    MatInputModule
  ],
  template: `
    <div class="dataset-dialog-backdrop" (click)="onCancel()"></div>
    <div class="dataset-dialog" (click)="$event.stopPropagation()">
      <h2>Add to Dataset</h2>

      <div class="dialog-content">
        <div class="form-field">
          <label>Dataset Scope</label>
          <mat-form-field appearance="outline">
            <mat-select [(ngModel)]="datasetScope" (ngModelChange)="onScopeChange()">
              <mat-option value="full-thread">Full Thread (All Turns)</mat-option>
              <mat-option value="single-turn">Single Turn Only</mat-option>
            </mat-select>
          </mat-form-field>
          <p class="field-description">
            {{ datasetScope === 'full-thread'
              ? 'Add all conversation turns from this thread as separate examples'
              : 'Add only the current turn as a single example' }}
          </p>
        </div>

        <div class="form-field">
          <mat-checkbox [(ngModel)]="includeSystemPrompts" (ngModelChange)="onIncludeSystemPromptsChange()">
            Include System Prompts
          </mat-checkbox>
          <p class="field-description">
            Include system messages in the dataset examples
          </p>
        </div>

        <div class="form-field">
          <label>Dataset Name (Optional)</label>
          <mat-form-field appearance="outline">
            <input matInput
                   [(ngModel)]="customDatasetName"
                   (ngModelChange)="onDatasetNameChange()"
                   [placeholder]="defaultDatasetName"
                   type="text">
          </mat-form-field>
          <p class="field-description">
            Leave empty to use default: {{ defaultDatasetName }}
          </p>
        </div>
      </div>

      <div class="dialog-actions">
        <button mat-button (click)="onCancel()">Cancel</button>
        <button mat-raised-button color="primary" (click)="onConfirm()">
          Add to Dataset
        </button>
      </div>
    </div>
  `,
  styles: [`
    .dataset-dialog-backdrop {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      z-index: 1000;
    }

    .dataset-dialog {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: white;
      border-radius: 8px;
      padding: 24px;
      max-width: 500px;
      width: 90%;
      z-index: 1001;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
    }

    h2 {
      margin: 0 0 20px 0;
      font-size: 20px;
      font-weight: 500;
    }

    .dialog-content {
      margin-bottom: 24px;
    }

    .form-field {
      margin-bottom: 20px;
    }

    .form-field label {
      display: block;
      margin-bottom: 8px;
      font-weight: 500;
      color: #333;
    }

    .field-description {
      margin: 4px 0 0 0;
      font-size: 12px;
      color: #666;
    }

    mat-form-field {
      width: 100%;
    }

    .dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
  `]
})
export class DatasetDialogComponent {
  @Input() datasetScope: 'single-turn' | 'full-thread' = 'full-thread';
  @Input() includeSystemPrompts = false;
  @Input() customDatasetName = '';
  @Input() currentDate = new Date().toISOString().split('T')[0];

  @Output() confirm = new EventEmitter<void>();
  @Output() cancel = new EventEmitter<void>();
  @Output() dataScopeChange = new EventEmitter<'single-turn' | 'full-thread'>();
  @Output() includeSystemPromptsChange = new EventEmitter<boolean>();
  @Output() customDatasetNameChange = new EventEmitter<string>();

  get defaultDatasetName(): string {
    return `annotation-${this.datasetScope}-${this.currentDate}`;
  }

  onScopeChange(): void {
    this.dataScopeChange.emit(this.datasetScope);
  }

  onIncludeSystemPromptsChange(): void {
    this.includeSystemPromptsChange.emit(this.includeSystemPrompts);
  }

  onDatasetNameChange(): void {
    this.customDatasetNameChange.emit(this.customDatasetName);
  }

  onConfirm(): void {
    this.confirm.emit();
  }

  onCancel(): void {
    this.cancel.emit();
  }
}
