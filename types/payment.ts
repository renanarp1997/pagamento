export type DayStatus = "P" | "O" | "V" | "M";
export type DayWorkStatus = "pending" | "off" | "full" | "half" | "absence";
export type AbsencePaymentType = "unpaid" | "paid" | "custom_discount" | "no_change";
export type HolidayWorkedStatus = "off" | "pending" | "not_worked" | "full" | "half";
export type HolidayPaymentType = "unpaid" | "normal" | "double" | "custom";
export type DayValueOverrideType = "default" | "final_value" | "addition" | "discount";

export type DayConfiguration = {
  workStatus: DayWorkStatus;
  observation?: string;
  absence?: {
    paymentType: AbsencePaymentType;
    reason?: string;
    customDiscount?: number;
  };
  holiday?: {
    isHoliday: boolean;
    name?: string;
    workedStatus: HolidayWorkedStatus;
    paymentType: HolidayPaymentType;
    customValue?: number;
    payWithoutWork?: boolean;
  };
  valueOverride?: {
    type: DayValueOverrideType;
    value?: number;
  };
  updatedAt?: string;
};

export type Period = "first" | "second";

export type ThemeMode = "light" | "dark";

export type PaymentPeriod = "daily" | "weekly" | "fortnightly" | "monthly";

export type PaymentSettings = {
  rateBasis?: "daily";
  weekdays?: number[];
  halfWeekdays?: number[];
  period: PaymentPeriod;
  dailyValue: number;
  halfDayValue: number | null;
  periodValue: number;
  workDaysPerPeriod: number;
};

export type PaymentRates = {
  weekdays?: number[];
  halfWeekdays?: number[];
  fullDay: number;
  halfDay: number;
};

export type PeriodData = Record<number, DayStatus>;

export type MonthData = {
  closed?: Record<string, PaymentRates>;
  savedRates?: Record<string, PaymentRates>;
  first: PeriodData;
  second: PeriodData;
  daySettings: Record<string, DayConfiguration>;
};

export type PeriodSummary = {
  absences: number;
  holidays: number;
  pending: number;
  expected: number;
  attended: number;
  fullDays: number;
  halfDays: number;
  daysOff: number;
  workedDays: number;
  totalDays: number;
  otherTotal: number;
  fullTotal: number;
  halfTotal: number;
  total: number;
  workedPercentage: number;
  averagePerWorkedDay: number;
  averagePerCalendarDay: number;
};

export type SavedMonth = {
  key: string;
  year: number;
  month: number;
  data: MonthData;
};

export type UndoAction = {
  id: string;
  timestamp: string;
  year: number;
  month: number;
  clearedState: string;
  previousState: MonthData;
};

export type BulkDayUpdate = {
  schedule?: PaymentRates;
  includeHolidays?: boolean;
  status?: DayStatus;
  absence?: boolean;
  observation?: string;
  finalValue?: number;
};
