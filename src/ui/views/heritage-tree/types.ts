import type { PersonNode } from '../../../core/family-graph';

export type HeritageTreeViewMode = 'family' | 'pedigree' | 'fan' | 'descendants';

export interface HeritagePersonCard {
	crId: string;
	name: string;
	firstName: string;
	sex: 'M' | 'F' | 'X' | 'U' | '';
	birthYear: string | null;
	deathYear: string | null;
	birthDate?: string | null;
	deathDate?: string | null;
	isLiving: boolean;
	avatarUrl: string | null;
	generation: number;
	/** Sosa number for pedigree/fan (1 = root, 2 = father, 3 = mother, ...) */
	sosa: number;
	fatherCrId: string | null;
	motherCrId: string | null;
	spouseCrIds: string[];
	childrenCrIds: string[];
	unions?: Array<{ spouseCrId: string; status?: string; start?: string; end?: string; type?: string }>;
	/** Branch color key for pedigree/fan (paternal-gf, paternal-gm, maternal-gf, maternal-gm) */
	branch: 'root' | 'paternal' | 'maternal' | 'paternal-gf' | 'paternal-gm' | 'maternal-gf' | 'maternal-gm';
}

export interface HeritagePlaceholder {
	kind: 'father' | 'mother';
	childCrId: string;
	generation: number;
	sosa: number;
	branch: HeritagePersonCard['branch'];
}

export interface HeritageTreeModel {
	rootCrId: string;
	rootName: string;
	view: HeritageTreeViewMode;
	generations: number;
	people: HeritagePersonCard[];
	placeholders: HeritagePlaceholder[];
	visibleCount: number;
	totalPeople: number;
}

export interface HeritageTreeRenderOptions {
	view: HeritageTreeViewMode;
	generations: number;
	rootCrId: string;
	showAvatars: boolean;
	onSelectPerson?: (crId: string) => void;
	onSearchFocus?: () => void;
	resolveAvatarUrl?: (person: PersonNode) => string | null;
}
