import { CommonModule } from '@angular/common';
import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { MaterialModule } from '../../../material.module';
import { NumberMessageLogResponse } from '../models/log.model';

@Component({
  standalone: true,
  selector: 'app-number-message-log',
  templateUrl: './number-message-log.component.html',
  styleUrl: './number-message-log.component.scss',
  imports: [CommonModule, MaterialModule]
})
export class NumberMessageLogComponent implements OnInit, OnDestroy {
  @Input() row: NumberMessageLogResponse | null = null;

  //#region Number-Message-Log
  ngOnInit(): void {}
  //#endregion

  //#region Utility Methods
  ngOnDestroy(): void {}
  //#endregion
}
