
export class JwtContainer {
    sub: string;
    exp: number;
    user: JwtUser;

    constructor(sub: string, exp: number, user: any) {
        this.sub = sub;
        this.exp = exp;
        // Parse userGroups from comma-delimited string to array
        const userGroupsRaw = user.userGroups;
        let userGroups: string[] = [];
        if (userGroupsRaw) {
            if (Array.isArray(userGroupsRaw)) {
                userGroups = userGroupsRaw.map(group => String(group));
            } else if (typeof userGroupsRaw === 'string') {
                userGroups = userGroupsRaw.split(',').map(group => group.trim()).filter(g => g);
            }
        }
        
        // Parse officeAccess from comma-delimited string to number array
        const officeAccessRaw = user.officeAccess;
        let officeAccess: number[] = [];
        if (officeAccessRaw) {
            if (Array.isArray(officeAccessRaw)) {
                officeAccess = officeAccessRaw.map(id => typeof id === 'string' ? parseInt(id, 10) : id).filter(id => !isNaN(id));
            } else if (typeof officeAccessRaw === 'string') {
                officeAccess = officeAccessRaw.split(',').map(id => parseInt(id.trim(), 10)).filter(id => !isNaN(id));
            }
        }

        const propertiesRaw = user.properties;
        let properties: string[] = [];
        if (propertiesRaw) {
            if (Array.isArray(propertiesRaw)) {
                properties = propertiesRaw.map(propertyId => String(propertyId).trim()).filter(propertyId => propertyId);
            } else if (typeof propertiesRaw === 'string') {
                properties = propertiesRaw.split(',').map(propertyId => propertyId.trim()).filter(propertyId => propertyId);
            }
        }
        
        const startupPageRaw = user.startupPage ?? user.startupPageId;
        const startupPage = startupPageRaw !== undefined && startupPageRaw !== null
            ? (typeof startupPageRaw === 'number' ? startupPageRaw : parseInt(String(startupPageRaw), 10))
            : 0;
        const defaultPageSizeRaw = user.defaultPageSize;
        const defaultPageSize = defaultPageSizeRaw !== undefined && defaultPageSizeRaw !== null
            ? (typeof defaultPageSizeRaw === 'number' ? defaultPageSizeRaw : parseInt(String(defaultPageSizeRaw), 10))
            : 10;
        const defaultOfficeIdRaw = user.defaultOfficeId ?? user.defaultOffice;
        const defaultOfficeId = defaultOfficeIdRaw !== undefined && defaultOfficeIdRaw !== null
            ? (typeof defaultOfficeIdRaw === 'number' ? defaultOfficeIdRaw : parseInt(String(defaultOfficeIdRaw), 10))
            : null;
        const agentId = user.agentId ?? null;
        const docuSignUserIdRaw = user.docuSignUserId ?? user.DocuSignUserId ?? null;
        const docuSignUserId = docuSignUserIdRaw == null || String(docuSignUserIdRaw).trim() === ''
            ? null
            : String(docuSignUserIdRaw).trim();
        const userGuid = user.userGuid || user.userId || '';

        const enabledFeaturesRaw = user.enabledFeatures ?? user.EnabledFeatures;
        let enabledFeatureTypeIds: number[] | undefined;
        if (enabledFeaturesRaw !== undefined && enabledFeaturesRaw !== null) {
            if (Array.isArray(enabledFeaturesRaw)) {
                enabledFeatureTypeIds = enabledFeaturesRaw
                    .map((featureTypeId: unknown) => typeof featureTypeId === 'number' ? featureTypeId : parseInt(String(featureTypeId), 10))
                    .filter((featureTypeId: number) => !isNaN(featureTypeId));
            } else if (typeof enabledFeaturesRaw === 'string') {
                enabledFeatureTypeIds = enabledFeaturesRaw === ''
                    ? []
                    : enabledFeaturesRaw.split(',').map((featureTypeId: string) => parseInt(featureTypeId.trim(), 10)).filter((featureTypeId: number) => !isNaN(featureTypeId));
            }
        }
        
        this.user = new JwtUser(
            userGuid,
            user.organizationId || '',
            user.firstName || '',
            user.lastName || '',
            user.email || '',
            user.phone || '',
            userGroups,
            officeAccess,
            startupPage,
            defaultPageSize,
            defaultOfficeId,
            agentId,
            properties,
            enabledFeatureTypeIds,
            docuSignUserId,
            user.ableToChangeRoles === true
        );
    }
}

export class JwtUser {
    userGuid: string;
    userId: string;
    organizationId: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    userGroups: string[];
    officeAccess: number[];
    startupPage: number;
    startupPageId: number;
    defaultPageSize: number;
    defaultOfficeId: number | null;
    agentId: string | null;
    properties: string[];
    enabledFeatureTypeIds?: number[];
    docuSignUserId?: string | null;
    ableToChangeRoles: boolean;
  


    constructor(
        userGuid: string,
        organizationId: string,
        firstName: string,
        lastName: string,
        email: string,
        phone: string,
        userGroups: string[],
        officeAccess: number[],
        startupPage: number,
        defaultPageSize: number = 10,
        defaultOfficeId: number | null = null,
        agentId: string | null = null,
        properties: string[] = [],
        enabledFeatureTypeIds?: number[],
        docuSignUserId: string | null = null,
        ableToChangeRoles: boolean = false
    ) {
        this.userGuid = userGuid;
        // Keep userId for backward compatibility in existing UI code paths.
        this.userId = userGuid;
        this.organizationId = organizationId;
        this.firstName = firstName;
        this.lastName = lastName;
        this.email = email;
        this.phone = phone;
        this.userGroups = userGroups;
        this.officeAccess = officeAccess;
        this.startupPage = startupPage;
        // Keep startupPageId for backward compatibility in existing UI code paths.
        this.startupPageId = startupPage;
        this.defaultPageSize = defaultPageSize;
        this.defaultOfficeId = defaultOfficeId;
        this.agentId = agentId;
        this.properties = properties;
        this.enabledFeatureTypeIds = enabledFeatureTypeIds;
        this.docuSignUserId = docuSignUserId;
        this.ableToChangeRoles = ableToChangeRoles;
    }
}