export enum CommonMessage {
	Error = 'Error',
	Success = 'Success...',
	ServiceError = 'Service Error',
	Unauthorized = 'Unauthorized',
	TryAgain = ' Please try again later, or contact your administrator.',
	TryAgainPublic = ' Please try again later, or contact us.',
	RequestFailed = 'RentAll was unable to complete your request.',
	InvalidData = 'Some of the information entered is not valid. Please review it and try again.',
	NoAccess = 'You do not have access to do this. Please contact your administrator.',
	SessionTimeout = 'Your session has expired. Please log in again.',
	UnauthorizedAction = 'You are not authorized to perform this action.'
  }
  
  export enum CommonTimeouts {
	Success = 3000,
	Error = 5000, // Set as default
	Extended = 10000,
	NeedsUserAcknowledgement = 0
  }
  
  export const emptyGuid = '00000000-0000-0000-0000-000000000000';
  
  