/* ==========================================================================
   GUIDE : l'assistant de règles (onglet « IA »)
   Tout est local : pas de compte, pas de serveur, rien n'est envoyé.
   Règles de D&D 5e reformulées, avec ce que le site applique lui-même.

   Pour ajouter une réponse, copier une ligne de GUIDE_ACTIONS ou GUIDE_RULES.
   `k` : expressions séparées par « | ». Chaque mot est un début de mot :
   « grimp » reconnaît grimper, grimpe, grimpons. Les fautes courantes passent.
   « !sort » : mot exact · « =la ca » : mots à la suite · « ~combat » : indice faible.
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. ACTIONS : ce qu'un joueur veut tenter
   stat : caractéristique du jet (la première) · skill : compétence ·
   vs : jet opposé (sinon, difficulté fixée par le MJ) · cost : prix en combat ·
   item : objet qui aide (nom exact de la boutique) · cls : conseil par classe
   -------------------------------------------------------------------------- */
const GUIDE_ACTIONS = [
  { t: 'Crocheter une serrure', k: 'crochet|serrure|ouvrir porte verrouil|ouvrir porte ferme|porte verrouil|porte ferm|porte bloqu|porte coinc|coffre ferm|coffre verrouil', stat: 'dex', skill: 'outils de voleur', cost: 'une action', item: 'Outils de voleur',
    txt: 'Il faut des outils de voleur. Sans eux, il reste la force ou un sort.' },
  { t: 'Enfoncer une porte ou casser un objet', k: 'defonc|enfonc|casser|forcer porte|forcer coffre|briser|detruire porte|fracass', stat: 'for', skill: 'Athlétisme', cost: 'une action', item: 'Pied-de-biche',
    txt: 'Une porte en bois tourne autour de 15, une porte renforcée de 20. Cela fait du bruit : tout le couloir vous a entendu.' },
  { t: 'Escalader', k: 'escalad|grimp|monter mur|monter arbre|descendre falaise|corde', stat: 'for', skill: 'Athlétisme', cost: 'le déplacement (chaque case compte double)', item: 'Corde de chanvre (18m)',
    txt: 'Pas de jet si la paroi est facile. Si elle est lisse ou mouillée, le MJ en demande un. En cas de chute : 1d6 dégâts par tranche de 3 m.' },
  { t: 'Sauter', k: 'saut|bondir|franchir|enjamb', stat: 'for', skill: 'Athlétisme', cost: 'le déplacement', calc: jumpText,
    txt: 'Pas de jet tant que vous restez dans cette distance. Pour aller plus loin ou bien se recevoir, le MJ demande un jet.' },
  { t: 'Nager', k: 'nager|nage|plonger|traverser riviere|traverser eau', stat: 'for', skill: 'Athlétisme', cost: 'le déplacement (chaque case compte double)',
    txt: 'Eau calme : pas de jet. Courant ou tempête : jet. On retient son souffle 1 minute + 1 par point de modificateur de CON.' },
  { t: 'Garder l\'équilibre ou faire une acrobatie', k: 'equilibre|acrobat|rouler|glisser|pirouett|poutre|traverser pont|pont corde|passer entre jambe', stat: 'dex', skill: 'Acrobaties', cost: 'le déplacement',
    txt: 'Sur une corde, de la glace ou une poutre. Un échec vous fait en général tomber à terre.' },
  { t: 'Se cacher ou avancer sans bruit', k: 'cach|cach derriere arbre|passer derriere|sans faire voir|sans etre vu|pas faire voir|discret|discretion|furti|sans bruit|silenc|infiltr|faufil|planqu|embuscad|surprendre', stat: 'dex', skill: 'Discrétion', vs: 'la Perception de ceux qui pourraient vous voir', cost: 'une action',
    txt: 'Impossible si on vous voit clairement : mettez-vous d\'abord derrière un mur ou dans le noir. Votre première attaque depuis la cachette a l\'avantage, puis vous êtes repéré.',
    cls: { Roublard: 'Dès le niveau 2, un roublard se cache en action bonus.' } },
  { t: 'Fouiller un lieu', k: 'fouill|cherch|inspect|examin|passage secret|porte secrete|indice|enquet', stat: 'int', skill: 'Investigation', cost: 'une action',
    txt: 'Dites au MJ où vous regardez : « derrière le tableau » marche mieux que « partout ». Pour remarquer quelque chose au passage, c\'est la Perception (SAG).' },
  { t: 'Observer ou écouter', k: 'ecout|espionn|regard trou serrure|observ|percept|regard|guetter|remarqu|entendre|surveil|monter garde|tour garde', stat: 'sag', skill: 'Perception', cost: 'une action',
    txt: 'Sans rien demander, vous avez une Perception passive : 10 + SAG. Le MJ la compare à ce qui se cache.' },
  { t: 'Repérer ou désamorcer un piège', k: 'piege|desamorc|desactiv', stat: 'dex', skill: 'outils de voleur', cost: 'une action', item: 'Outils de voleur',
    txt: 'En trois temps : le voir (SAG, Perception), comprendre comment il marche (INT, Investigation), puis le désarmer (DEX). Un gros échec peut le déclencher.' },
  { t: 'Convaincre quelqu\'un', k: 'persua|convainc|negoci|marchand prix|marchander|baisser prix|diplomat|seduir|draguer|charmer garde|supplier|demander service|amadou', stat: 'cha', skill: 'Persuasion', cost: 'parler est gratuit, convaincre prend une action',
    txt: 'Jouez la scène d\'abord : un bon argument fait baisser la difficulté. Personne n\'accepte l\'impossible, même sur un 20.' },
  { t: 'Mentir ou bluffer', k: 'mentir|mens|menti|bluff|tromp|arnaqu|deguis|faire passer pour|baratin', stat: 'cha', skill: 'Tromperie', vs: 'la Perspicacité de votre interlocuteur', cost: 'une action',
    txt: 'Plus le mensonge est énorme, plus la personne a de chances de douter.' },
  { t: 'Intimider', k: 'intimid|menac|faire peur|effrayer|interrog|interrog prisonnier|faire parler', stat: 'cha', skill: 'Intimidation', cost: 'une action',
    txt: 'Le MJ peut accepter FOR si vous pliez une barre de fer devant lui. Cela marche sur le moment, mais la personne s\'en souviendra.' },
  { t: 'Deviner si quelqu\'un ment', k: 'ment il|mensonge|perspicac|detecter mens|intention|dit verite|confiance', stat: 'sag', skill: 'Perspicacité', vs: 'sa Tromperie', cost: 'une action',
    txt: 'Vous sentez le malaise, vous ne lisez pas ses pensées.' },
  { t: 'Voler quelque chose', k: 'voler bourse|voler objet|voler quelqu|voler un|derob|pickpocket|escamot|chaparder|faire poche|voler marchand', stat: 'dex', skill: 'Escamotage', vs: 'la Perception de la victime', cost: 'une action',
    txt: 'Attendez qu\'elle soit distraite : un compagnon qui fait diversion donne l\'avantage.' },
  { t: 'Distraire ou se produire en public', k: 'diversion|distrai|chanter|musique|danser|jouer luth|represent|raconter histoire', stat: 'cha', skill: 'Représentation', cost: 'une action',
    txt: 'Bonne façon de gagner quelques pièces à l\'auberge, ou d\'occuper un garde.' },
  { t: 'Stabiliser un compagnon à terre', k: 'stabilis|sauver allie|sauver compagnon|sauver ami|allie terre|ami terre|allie mourant|compagnon mourant|compagnon terre|medecine|premiers soins|reanim|relever allie|relever ami|relever compagnon', stat: 'sag', skill: 'Médecine', dc: 10, cost: 'une action',
    txt: 'Réussi : il ne risque plus de mourir, mais reste inconscient. Une potion ou un sort de soin est mieux : un seul PV suffit à le relever.' },
  { t: 'Pister, chasser ou s\'orienter', k: 'pister|piste|trace|chass|orienter|se perdre|perdu foret|trouver manger|survie|pecher|cuisin|bivouac|feu camp', stat: 'sag', skill: 'Survie', cost: 'hors combat',
    txt: 'La pluie ou le temps passé rendent les traces plus dures à suivre.' },
  { t: 'Calmer ou dresser un animal', k: 'dress|calmer animal|apprivois|calmer loup|calmer cheval|calmer ours|animal', stat: 'sag', skill: 'Dressage', cost: 'une action',
    txt: 'Offrir à manger aide beaucoup. Un monstre affamé ou magique n\'écoute pas.' },
  { t: 'Reconnaître une magie ou une rune', k: 'arcane|rune|identifi|reconnaitre sort|objet magique|detecter magie|dechiffr', stat: 'int', skill: 'Arcanes', cost: 'une action',
    txt: 'Pour un objet magique : le garder en main pendant un repos court révèle ses pouvoirs.' },
  { t: 'Se souvenir d\'une histoire ou d\'un savoir', k: 'histoire royaume|legende|souvenir|connaissance|religion|quel dieu|nature plante|savoir si|je connais|est ce que je sais', stat: 'int', skill: 'Histoire, Religion ou Nature', cost: 'gratuit',
    txt: 'Demandez « est-ce que mon personnage sait… ? ». Le MJ choisit la compétence.' },
  { t: 'Agripper un ennemi', k: 'agripp|etrangl|attraper ennemi|saisir ennemi|immobilis|lutte|empoign|plaquer|maitriser garde|retenir ennemi|attraper gobelin', stat: 'for', skill: 'Athlétisme', vs: 'son Athlétisme (FOR) ou ses Acrobaties (DEX), au choix de la cible', cost: 'une attaque',
    txt: 'Il faut une main libre, et une cible d\'une taille de plus que vous au maximum. Réussi : elle ne peut plus se déplacer. Vous pouvez la traîner à moitié vitesse.', cond: 'Le MJ peut poser l\'état « Entravé » sur son jeton.' },
  { t: 'Pousser ou faire tomber', k: 'pouss|bouscul|renvers|faire tomber|croche pied|jeter falaise|mettre terre', stat: 'for', skill: 'Athlétisme', vs: 'son Athlétisme (FOR) ou ses Acrobaties (DEX)', cost: 'une attaque',
    txt: 'Réussi : elle tombe à terre ou recule d\'une case, au choix. Pensez aux ravins et aux feux de camp.' },
  { t: 'Se libérer', k: 'liberer|echapper etreinte|sortir filet|se detach|etre agripp|suis agripp|suis entrav|suis attach|defaire lien', stat: 'for', skill: 'Athlétisme', cost: 'une action', vs: 'la FOR de celui qui vous tient (ou une difficulté fixe pour des liens)',
    txt: 'Vous pouvez utiliser vos Acrobaties (DEX) à la place si c\'est mieux.' },
  { t: 'Désarmer un ennemi', k: 'desarmer ennemi|desarmer adversaire|faire lacher|lacher arme|arracher arme|desarmer garde|desarmer', stat: 'for', skill: 'jet d\'attaque', vs: 'son Athlétisme ou ses Acrobaties', cost: 'une attaque',
    txt: 'Règle facultative : demandez au MJ. Réussi : pas de dégâts, mais l\'arme tombe au sol.' },
  { t: 'Lancer ou attraper un objet', k: 'lancer pierre|lancer objet|lancer torche|lancer huile|jeter objet|jeter pierre|attraper objet|lancer chaise|arme improvis', stat: 'dex', skill: 'jet d\'attaque', cost: 'une action',
    txt: 'Une arme improvisée fait 1d4. Portée normale : 4 cases, jusqu\'à 12 avec désavantage.' },
  { t: 'Porter ou soulever lourd', k: 'soulev|porter lourd|porter corps|deplacer rocher|pousser rocher|capacite charge|poids', stat: 'for', skill: 'Athlétisme', cost: 'une action', calc: carryText, txt: 'En dessous, pas de jet. Au-dessus, il faut de l\'aide ou un levier.' }
];

/* --------------------------------------------------------------------------
   2. RÈGLES ET AIDE DU SITE
   tab : page du livre « Règles » · site : ce que fait le site · b : boutons
   -------------------------------------------------------------------------- */
const GUIDE_RULES = [
  { t: 'Ce qu\'on fait à son tour', k: '~mon tour|tour combat|deroul combat|comment combat|regle combat|comment se battre|marche combat|~combat|round', tab: 'combat',
    txt: 'À votre tour : un déplacement, une action (attaquer, lancer un sort, sprinter, aider…), et parfois une action bonus. Vous pouvez bouger avant et après avoir agi.', site: 'Cases vertes : où vous pouvez aller. Touchez un ennemi pour l\'attaquer, puis « Fin de Tour ».' },
  { t: 'Attaquer', k: 'attaqu|donner coup|coup epee|=on touche|=je touche|frapp|taper|tirer|toucher ennemi|jet attaque|tuer', tab: 'combat', calc: weaponText,
    txt: 'd20 + caractéristique + maîtrise. Il faut égaler ou dépasser la CA de la cible. Ensuite seulement, on lance les dégâts.', site: 'Touchez le monstre : le site fait tous les calculs.' },
  { t: 'Critique et échec automatique', k: 'critique|20 naturel|vingt naturel|1 naturel|fumble|faire 20|faire 1|fait 20|fait 1', tab: 'combat',
    txt: 'À l\'attaque, un 20 sur le dé touche toujours et double les dés de dégâts. Un 1 rate toujours. Pour un jet de compétence, 20 et 1 n\'ont rien de spécial : c\'est le total qui compte.' },
  { t: 'Avantage et désavantage', k: 'avantage|desavantage|deux d20|2d20', tab: 'fond',
    txt: 'Avantage : deux d20, on garde le plus haut. Désavantage : le plus bas. Plusieurs avantages n\'en font qu\'un, et un avantage annule un désavantage.\nPour l\'obtenir : attaquer caché, une cible entravée, étourdie ou endormie, ou se faire aider par un allié.' },
  { t: 'Action bonus', k: 'action bonus|agir deux|deux action|action en plus|deuxieme action', tab: 'combat',
    txt: 'Vous n\'en avez une que si une capacité, un sort ou une seconde arme le dit, et une seule par tour. Si vous lancez un sort en action bonus, l\'autre sort du tour doit être un tour de magie.' },
  { t: 'Réaction', k: 'reaction|contre sort', tab: 'combat',
    txt: 'Une seule par round, même pendant le tour d\'un autre : attaque d\'opportunité, sort « Bouclier », action préparée. Elle revient au début de votre tour.' },
  { t: 'Attaque d\'opportunité', k: 'opportunite|fuir|fuite|partir combat|quitter combat|desengag|enfui|reculer|m eloigner|echapper combat',
    txt: 'Quitter la portée d\'un ennemi lui donne une attaque gratuite, avec sa réaction.\nPour partir sans risque : l\'action « Se désengager ». Si vous êtes déjà loin, sprintez.', site: 'Ces attaques ne partent pas toutes seules : c\'est le MJ qui les déclenche.', b: 'dash' },
  { t: 'Esquiver', k: 'esquiv|me defendre|se defendre|parer|defensive|mode defense|me proteger|se proteger',
    txt: 'L\'action « Esquiver » : jusqu\'à votre prochain tour, les attaques contre vous ont le désavantage, et vos sauvegardes de DEX ont l\'avantage. Idéal pour tenir un couloir.', site: 'Annoncez-le au MJ : il tiendra compte du désavantage, ou posera l\'état « Protégé » (+2 à la CA).' },
  { t: 'Aider un compagnon', k: 'aider allie|aider compagnon|aider ami|aider quelqu|aider autre|action aider|donner avantage|entraid|proteger ami|proteger allie|proteger compagnon|defendre ami|defendre allie',
    txt: 'L\'action « Aider » : votre allié a l\'avantage sur son prochain jet. En combat, vous devez être au contact de l\'ennemi visé.' },
  { t: 'Préparer une action', k: 'prepar|attendre que|des que il|retarder|attendre mon tour',
    txt: 'Vous dites : « dès qu\'il passe la porte, je tire ». Cela prend votre action, puis votre réaction quand le moment arrive. Si rien ne se passe, c\'est perdu.' },
  { t: 'Sprinter et se déplacer', k: 'sprint|courir|foncer|deplac|bouger|vitesse|marcher|mouvement|combien case', tab: 'combat', calc: speedText,
    txt: '1 case = 1,5 m. Le terrain difficile (boue, broussailles, escalade, nage) compte double. Sprinter double la distance contre votre action.', b: 'dash' },
  { t: 'Se battre avec deux armes', k: 'deux arme|2 arme|seconde arme|deux dague|2 dague|ambidex|deuxieme arme',
    txt: 'Avec deux armes légères (dagues, épées courtes) : après votre attaque, une action bonus permet de frapper avec l\'autre. On n\'ajoute pas la caractéristique à ces dégâts-là.' },
  { t: 'Assommer sans tuer', k: 'assomm|non mortel|sans tuer|capturer|prisonnier|vivant',
    txt: 'Si c\'est un coup de mêlée qui le fait tomber à 0 PV, vous pouvez décider de l\'assommer. Annoncez-le au moment du coup.' },
  { t: 'Viser un endroit précis', k: 'viser tete|viser oeil|viser jambe|decapit|couper tete|viser',
    txt: 'D&D 5 n\'a pas de règle pour viser la tête ou la jambe : les PV s\'en chargent. Décrivez le coup, et le MJ peut accorder un effet en échange d\'un désavantage.' },
  { t: 'Tirer de près ou de loin', k: 'tirer pres|tirer loin|tir pres|arc corps|arc contact|tirer contact|longue distance|distance arc|=a portee|quelle portee|portee arc|portee arme', tab: 'equip',
    txt: 'Tirer avec un ennemi collé à vous donne le désavantage : reculez d\'abord, ou sortez une dague.', site: 'Portées en cases : mêlée 1, lance et fouet 2, arbalète 5, arc et bâton 7.' },
  { t: 'Se mettre à l\'abri', k: 'abri|couvert|derriere mur|derriere arbre|cover',
    txt: 'À moitié caché : +2 à la CA et aux sauvegardes de DEX. Aux trois quarts : +5. Entièrement caché : on ne peut pas vous viser.', site: 'Les murs, portes fermées et gros meubles bloquent vraiment les tirs.' },
  { t: 'À terre', k: 'a terre|tombe par terre|se relever|me relever|allong|ramper',
    txt: 'Se relever coûte la moitié du déplacement. À terre : vos attaques ont le désavantage, celles des ennemis au contact ont l\'avantage, celles de loin le désavantage.' },
  { t: 'À 0 PV : les jets de mort', k: 'jet mort|jets mort|mourir|mort|0 pv|zero pv|inconscient|ressuscit|meurt', tab: 'combat',
    txt: 'À chacun de vos tours, un d20 : 10 ou plus, un succès ; moins, un échec. Trois succès : stabilisé. Trois échecs : mort. Un 20 vous relève avec 1 PV, un 1 compte double. Le moindre soin vous remet debout.', site: 'Le site lance ces jets tout seul. Après trois échecs, seul le MJ peut vous relever.' },
  { t: 'Se soigner', k: 'soign|soin|boire potion|potion combat|guerir|recuperer pv|regagner pv|recuperer vie|regagner vie|potion|remonter vie|blesse', calc: healText,
    txt: 'Potion, sort de soin, repas à l\'auberge ou repos. En combat, boire une potion prend une action.', b: 'shop' },
  { t: 'Repos court et repos long', k: 'repos|dormir|reposer|!camp|tente|auberge|nuit', tab: 'fond',
    txt: 'Court (1 h) : quelques PV, et les capacités qui reviennent au repos court. Long (8 h) : tous les PV, la mana et les emplacements de sorts. Un seul repos long par jour.', site: 'Pas de repos en combat. Le MJ lance le repos du groupe, ou louez une chambre à l\'auberge, ou plantez une tente.', b: 'inn' },
  { t: 'Lancer un sort', k: 'lancer sort|lance sort|jeter sort|utiliser magie|comment magie|!sort|magie|mana|utiliser sort', tab: 'magie', calc: magicText,
    txt: 'Un sort de niveau 1 ou plus prend un emplacement ; un tour de magie est gratuit. Soit vous faites un jet d\'attaque, soit la cible fait une sauvegarde contre 8 + maîtrise + votre caractéristique de sort.' },
  { t: 'Emplacements de sorts', k: 'emplacement|slot|plus de sort|recuperer sort|recuperer mana|plus de mana|plus de magie', tab: 'magie', calc: magicText,
    txt: 'Un emplacement se dépense à chaque sort (sauf les tours de magie). Un sort peut partir dans un emplacement plus grand que le sien. Ils reviennent au repos long, et au repos court pour l\'occultiste.' },
  { t: 'Concentration', k: 'concentr|maintenir sort|deux sort', tab: 'magie',
    txt: 'Un seul sort à concentration à la fois. Si vous prenez des dégâts : sauvegarde de CON, difficulté 10 ou la moitié des dégâts si c\'est plus. Raté, le sort s\'arrête.', site: 'Le site ne fait pas ce jet : pensez-y avec le MJ.' },
  { t: 'Sauvegarde', k: 'sauvegard|resister sort|save|jet protection', tab: 'carac',
    txt: 'Un d20 + la caractéristique demandée, pour échapper à un danger : DEX contre une explosion, CON contre un poison, SAG contre un charme. Souvent, réussir réduit les dégâts de moitié.' },
  { t: 'Difficulté d\'un jet (DD)', k: 'difficult|dd|quel jet|quel de|quel score|combien faire|reussir jet|rate jet|jet rate|echec|echou|si je rate|comment lancer de|quand lancer de|~jet', tab: 'fond',
    txt: 'd20 + votre modificateur, à comparer à un chiffre choisi par le MJ : 10 facile, 15 moyen, 20 difficile, 25 presque impossible. Rater n\'arrête pas l\'histoire : le MJ dit ce qui se passe.' },
  { t: 'Caractéristiques et modificateurs', k: 'caracterist|!stat|modificat|bonus force|sert force|dexterite|constitution|sagesse|charisme|intelligence', tab: 'carac',
    txt: 'FOR : frapper, porter. DEX : viser, esquiver, se cacher. CON : points de vie. INT : savoir. SAG : perception. CHA : parler aux gens.\nModificateur = (score − 10) ÷ 2, arrondi en bas : 14 donne +2.' },
  { t: 'Compétences et maîtrise', k: 'competenc|maitris', tab: 'carac',
    txt: 'Si votre personnage est entraîné dans une compétence, il ajoute son bonus de maîtrise : +2 au début, +3 au niveau 5, +4 au niveau 9.' },
  { t: 'Classe d\'armure (CA)', k: 'classe armure|=la ca|=ma ca|=sa ca|armure|bouclier|mieux protege', tab: 'equip', calc: acText,
    txt: 'C\'est le chiffre à atteindre pour vous toucher. Sans armure : 10 + DEX. Cuir 11 + DEX, cotte de mailles 16, plastron 17, armure complète 18, bouclier +2.', b: 'shop' },
  { t: 'Initiative', k: 'initiative|qui commence|ordre tour|premier jouer', tab: 'combat', txt: 'd20 + DEX au début du combat, puis du plus haut au plus bas jusqu\'à la fin.', site: 'Le MJ lance l\'initiative pour tout le monde.' },
  { t: 'Surprise', k: 'surpris|effet surprise|prendre par surprise', txt: 'Si vous étiez bien cachés, les ennemis surpris ne peuvent ni bouger ni agir à leur premier tour, ni utiliser de réaction avant la fin de celui-ci.' },
  { t: 'Chute', k: 'chute|tomber haut|tomber trou|tomber falaise|degat tomber', txt: '1d6 dégâts par tranche de 3 m, jusqu\'à 20d6, et vous finissez à terre.' },
  { t: 'Fatigue', k: 'fatigue|epuis|faim|soif', tab: 'cond', txt: 'Six niveaux, de « désavantage aux jets de caractéristique » jusqu\'à la mort. Un repos long avec à manger et à boire en retire un.' },
  { t: 'Les états', k: 'etat|condition|empoison|etourdi|endormi|entrav|gele|effraye|en feu|brule', tab: 'cond', calc: condText, txt: 'En général, une sauvegarde réussie à la fin de votre tour vous en débarrasse. Un antidote ou un élixir de santé marche aussi.' },
  { t: 'Invisible', k: 'invisib', tab: 'cond', txt: 'Vos attaques ont l\'avantage, celles contre vous le désavantage. On peut encore vous entendre. Le sort d\'invisibilité s\'arrête dès que vous attaquez.' },
  { t: 'Voir dans le noir', k: '~noir|fait noir|voir noir|obscur|torche|lanterne|lumiere|vision nocturne|voir nuit', txt: 'Sans lumière, on est comme aveugle : désavantage à l\'attaque. Elfes, nains, gnomes, semi-orcs et tieffelins voient dans le noir.', site: 'Allumez une torche ou une lanterne depuis l\'onglet de la bourse.', b: 'shop' },
  { t: 'Inspiration', k: 'inspir|recompense role', txt: 'Le MJ la donne quand vous jouez bien votre personnage. Elle se dépense pour avoir l\'avantage sur un jet. On ne peut en garder qu\'une.' },
  { t: 'Expérience et niveaux', k: 'experience|xp|niveau|level|monter niveau', txt: 'Niveau 2 à 300 XP, niveau 3 à 900, niveau 4 à 2 700, niveau 5 à 6 500.', site: 'Les monstres vaincus et les quêtes en donnent. Le niveau monte tout seul.' },
  { t: 'L\'argent', k: 'argent|monnaie|piece|platine|cuivre|gagner or|=de l or|=mon or', txt: '1 platine = 10 or = 100 argent = 1 000 cuivre. On en gagne avec les coffres, les monstres et les quêtes.', b: 'shop' },
  { t: 'Boutique et équipement', k: 'boutique|magasin|achet|achet potion|achet arme|achet epee|vendre|vente|equiper|equipement|changer arme|mettre armure', tab: 'equip', txt: 'Achetez à la boutique, puis touchez « Équiper » dans l\'onglet de la bourse. Les objets se revendent aussi.', b: 'shop' },
  { t: 'Parler à un personnage', k: 'parler|pnj|discuter|quete|mission|villageois', txt: 'Approchez-vous à deux cases ou moins et touchez son jeton. Une bulle « ! » signale une quête. Elles sont rappelées dans l\'onglet de la bourse.' },
  { t: 'Coffres et portes', k: 'ouvrir coffre|coffre|ouvrir porte|porte|mimique|mimic', txt: 'Mettez-vous à côté, puis touchez-le. Méfiance : un coffre peut être une mimique. Fermé à clé ? Demandez-moi « comment crocheter ».' },
  { t: 'Les pièges', k: 'piege|pieges|desamorcer piege|=piege par terre|=marcher sur piege|detecter piege', txt: 'En passant à côté, votre héros peut repérer un piège (Sagesse). Touchez-le pour le désamorcer (Dextérité). Un Roublard, ou des outils de voleur, aident beaucoup. Un filet vous retient ? Touchez votre jeton pour vous libérer.' },
  { t: 'Les escaliers', k: 'escalier|escaliers|=niveau suivant donjon|descendre etage|monter etage|etage', txt: 'Placez-vous à côté et touchez l\'escalier : le MJ est prévenu. C\'est lui qui fait changer tout le groupe de niveau.' },
  { t: 'Jouer sans vrai MJ', k: 'sans mj|pas de mj|histoire automatique|histoire auto|jouer a deux|deux joueurs|mj joue|conteur|=histoire', txt: 'Le MJ ouvre « Histoire automatique » : le site invente une histoire, fait jouer les monstres et raconte chaque étape. Avec « Jouer aussi un héros », le MJ a son propre personnage.' },
  { t: 'Voyager sur la carte du monde', k: 'carte du monde|voyag|partir vers|aller au village|aller au donjon|route|rencontre|=monde', txt: 'Bouton « Carte du monde ». Les lieux sont reliés par des routes, en jours de voyage. Chaque jour de route peut amener une rencontre. Le MJ fait partir le groupe ; un joueur peut proposer une destination.' },
  { t: 'Créer une carte au hasard', k: 'carte hasard|carte aleatoire|generer carte|creer carte|generer donjon|creer donjon|cree donjon|carte automatique', txt: 'Réservé au MJ : bouton « Carte au hasard », en haut de ses outils. Il choisit le lieu, la taille et la difficulté. Les monstres s\'adaptent au groupe.' },
  { t: 'Le vocal', k: 'vocal|micro|entend pas|entendre pas|=le son|casque', txt: 'Bouton « Rejoindre le vocal » en haut de la carte, puis autorisez le micro. Comptez une dizaine de secondes. Avec un casque, il n\'y a pas d\'écho.' },
  { t: 'À qui de jouer ?', k: 'qui jouer|qui joue|quand je joue|quand jouer|qui tour|=prochain tour', calc: turnText, txt: 'L\'ordre vient de l\'initiative, affichée en haut de la carte.' },
  { t: 'Points de vie (PV)', k: '!pv|combien pv|combien vie|point vie|reste vie|plus de vie', calc: healText, txt: 'Ils mesurent ce que vous pouvez encore encaisser. À 0, vous tombez inconscient et les jets de mort commencent.' },
  { t: 'Attaque sournoise', k: 'sournois', txt: 'Réservée au roublard : des dés de dégâts en plus, une fois par tour, si vous avez l\'avantage ou si un allié est au contact de la cible.', site: 'Elle s\'ajoute toute seule quand les conditions sont réunies.' },
  { t: 'Empoisonner son arme', k: 'empoison lame|empoison arme|empoison epee|empoison dague|empoison fleche|poison arme', txt: 'Il faut une dose de poison et une action. Elle sert pour le prochain coup qui touche.', site: 'Achetez un « Poison basique », puis « Enduire » dans l\'onglet de la bourse.', b: 'shop' },
  { t: 'Mettre le feu', k: 'incendi|mettre feu|bruler porte|bruler maison|bruler livre|allumer feu|bruler', txt: 'Une torche ou de l\'huile et quelque chose de sec suffisent, pour une action. Le feu s\'étend, et la fumée vous gêne aussi.', site: 'Sur une créature, le MJ pose l\'état « En feu » : 1d6 dégâts par tour.' },
  { t: 'Ligoter quelqu\'un', k: 'ligot|attach prisonnier|attach garde|attach ennemi|faire noeud', txt: 'Il doit être inconscient, consentant ou maîtrisé. Lancez DEX : c\'est le chiffre qu\'il devra battre pour se détacher.' },
  { t: 'Voler dans les airs', k: 'voler air|voler ciel|voler oiseau|envol|levit', txt: 'Il faut un sort, une monture ailée ou une race qui vole. Si vous tombez à terre en plein vol, vous chutez : 1d6 par tranche de 3 m.' },
  { t: 'Monter à cheval', k: 'cheval|monture|chevauch', txt: 'Monter ou descendre coûte la moitié du déplacement.', site: 'Le « Cheval de selle » de la boutique donne +4 cases en combat.', b: 'shop' },
  { t: 'Quelle arme choisir', k: 'meilleure arme|quelle arme|choisir arme', tab: 'equip', calc: weaponText, txt: 'Beaucoup de FOR : hache à deux mains (1d12) ou épée longue. Beaucoup de DEX : arc long ou arbalète, et restez loin. Une arme magique ajoute son bonus au toucher et aux dégâts.', b: 'shop' },
  { t: 'Se lancer comme débutant', k: 'debut|jamais joue|premiere fois|commenc|comment jouer|comment on joue|=comment ca marche|explique jeu|c est quoi dnd|donjon dragon', tab: 'fond',
    txt: 'Le MJ décrit la scène, vous dites ce que fait votre personnage, et on lance un d20 quand ça peut rater. Pas besoin de connaître les règles : dites ce que vous voulez faire, et demandez-moi quel jet lancer.' },
  { t: 'Choisir une classe', k: 'quelle classe|choisir classe|meilleure classe|classe debut|classe', tab: 'classes', txt: 'Pour débuter : guerrier ou barbare (solide, simple). Pour aider le groupe : clerc. Pour ruser : roublard. Pour la magie : mage ou ensorceleur, fragiles au début.' },
  { t: 'Choisir une race', k: 'quelle race|choisir race|meilleure race|race', tab: 'races', txt: 'Prenez celle qui augmente la caractéristique principale de votre classe : FOR pour un guerrier, DEX pour un roublard, INT pour un mage, SAG pour un clerc, CHA pour un barde.' },
  { t: 'Répartir ses points', k: 'point buy|27 point|repartir point|repartition', txt: '27 points, scores de 8 à 15. Montez à 15 la caractéristique de votre classe, puis CON à 14. Les bonus de race s\'ajoutent après.' },
  { t: 'Maîtriser une partie (MJ)', k: 'maitre jeu|quoi mj|role mj|etre mj|conseil mj|preparer partie|mener partie|creer combat|equilibr', tab: 'mj', txt: 'Dites oui, demandez un jet quand l\'échec serait intéressant, et avancez quand ça traîne. Pour un combat : commencez avec un monstre faible par joueur, et gardez des renforts.' }
];

/* --------------------------------------------------------------------------
   3. LIGNES PERSONNALISÉES : calculées d'après la fiche du joueur
   -------------------------------------------------------------------------- */
const gMod = (ch, k) => statModifier(ch.stats[k]);
const metres = (n) => String(Math.round(n * 10) / 10).replace('.', ',') + ' m';

/** Personnage conseillé : le sien, ou pour le MJ celui qu'il a sélectionné. */
const guideChar = () => (G.isMJ ? G.chars[G.selCh] || null : (G.myChar && G.chars[G.myChar.id]) || G.myChar || null);

function jumpText(ch) {
  const f = ch.stats.for, h = Math.max(0, 3 + gMod(ch, 'for')) * 0.3;
  return `${ch.name} saute ${metres(f * 0.3)} en longueur avec de l'élan (${Math.floor(f / 5)} cases), la moitié sans. En hauteur : ${metres(h)}.`;
}
function carryText(ch) { return `${ch.name} porte ${metres(ch.stats.for * 7.5).replace(' m', ' kg')}, et peut pousser ou soulever le double.`; }
function speedText(ch) { return `${ch.name} se déplace de ${moveSpeed(ch)} cases par tour.`; }
function acText(ch) { return `CA de ${ch.name} : ${ch.ac || calcAC(ch)}.`; }
function weaponText(ch) {
  const w = ch.weapon, m = gMod(ch, w.stat) + (w.bonus || 0);
  return `${w.name} : d20 ${formatModifier(m + (ch.profBonus || 2))} pour toucher, ${describeDamage(w.damage)}${formatModifier(m)} dégâts, ${w.range > 1 ? `portée ${w.range} cases` : 'au contact'}.`;
}
function healText(ch) {
  const have = healItems(ch).map((x) => x.name);
  return `${ch.name} : ${ch.hp}/${ch.maxHP} PV. ${have.length ? 'Dans le sac : ' + [...new Set(have)].join(', ') + '.' : 'Rien pour se soigner dans le sac.'}`;
}
function magicText(ch) {
  const c = CLASSES[ch.cls];
  if (!c || !c.spellcaster) return `${ch.cls} : pas de sorts. Un parchemin ou une baguette reste possible.`;
  const left = (ch.spellSlots || []).map((n, i) => `niv. ${i + 1} : ${Math.max(0, n - ((ch.usedSlots || [])[i] || 0))}/${n}`).join(', ');
  return `${ch.name} utilise ${STAT_LABELS[c.spellStat]}. Difficulté de ses sorts : ${8 + (ch.profBonus || 2) + gMod(ch, c.spellStat)}. Mana ${ch.mp}/${ch.maxMP}. Emplacements ${left}.`;
}
function turnText(ch) {
  if (!G.initOrd.length) return 'Pas de tour en cours : tout le monde peut agir librement.';
  if (!inFight() && currentTurnId() === ch.id) return 'Tour par tour : c\'est à vous. Avancez de votre vitesse, puis « Fin de tour ».';
  const now = currentTurnId(), t = tokById(now);
  return now === ch.id ? 'C\'est à vous !' : `C'est le tour de ${t && !fogHides(t) ? t.name : 'quelqu\'un d\'autre'}.`;
}
function condText(ch) {
  const on = CONDITIONS.filter((c) => ((tokById(ch.id) || {}).cond || []).includes(c.key));
  return on.length ? on.map((c) => `${c.name} : ${c.txt}`).join('\n') : `${ch.name} n'a aucun état en ce moment.`;
}

/** Objets du sac qui rendent des PV, avec leur place. */
const healItems = (ch) => (ch.inventory || []).map((name, i) => ({ name, i })).filter(({ name }) => {
  const u = useOf(name);
  return !/^Chambre|^Suite/.test(name) && ((u && u.heal) || (!u && (itemEffect(name) || {}).dice));
});

/** Sorts que ce personnage peut vraiment payer maintenant. */
function readySpells(ch) {
  return [...new Set([...(ch.spells || []), ...G.customSpells.map((s) => s.name)])].map((name) => ({ name, fx: spellFx(name) }))
    .filter(({ fx }) => fx && (!(ch.maxMP > 0) || (ch.mp >= fx.cost && freeSlot(ch, fx.cost) !== -1)));
}
const maxDice = (d) => { const m = /(\d+)d(\d+)(?:\+(\d+))?/.exec(d || ''); return m ? m[1] * (+m[2] + 1) / 2 + (+m[3] || 0) : 0; };

/* --------------------------------------------------------------------------
   4. « QUE FAIRE ? » : conseils d'après la situation sur la carte
   -------------------------------------------------------------------------- */
const toMap = (fn) => () => { showPane('map'); fn(); };

function guideNow() {
  const ch = guideChar(), t = ch && tokById(ch.id), fight = G.initOrd.length > 0;
  const turn = tokById(currentTurnId());
  if (!ch) {
    if (!G.isMJ) return { t: 'Pas encore de personnage', txt: 'Choisissez ou créez d\'abord un personnage, et je vous conseillerai selon la situation.' };
    return fight
      ? { t: 'Combat en cours', txt: `Au tour de ${turn ? turn.name : '…'}. Décrivez l'effet des coups, et pensez aux attaques d'opportunité. Un monstre intelligent vise le plus fragile ; une bête, le plus proche. À mi-vie, beaucoup préfèrent fuir.` }
      : { t: 'Côté Maître du Jeu', txt: 'Décrivez le lieu avec un son ou une odeur, puis demandez « que faites-vous ? ». Si la table hésite, faites arriver quelqu\'un ou quelque chose. Sélectionnez un héros pour des conseils sur lui.' };
  }
  if (!t) return { t: ch.name, txt: 'Ce personnage n\'est pas sur la carte : le MJ doit l\'y placer.' };
  if (isDead(t)) return { t: ch.name + ' est mort', txt: 'Seul le MJ peut le relever. Parlez-en ensemble : résurrection, marché avec un dieu, ou nouveau héros.' };
  if (t.hp <= 0) return { t: ch.name + ' est à terre', txt: 'Les jets de mort se font à vos tours. Demandez à un allié une potion, un sort de soin, ou un jet de Médecine (difficulté 10).' };

  const lines = [], b = [], hurt = t.hp / Math.max(1, t.maxHP || ch.maxHP) <= 0.4, stuck = condWith(t, 'lock');
  const foes = G.tokens.filter((k) => k.type === 'monster' && k.hp > 0 && !fogHides(k)).map((k) => ({ k, d: tokDist(t, k), seen: !sightBlocked(t, k) })).sort((a, z) => a.d - z.d);
  const heal = healItems(ch)[0], spells = readySpells(ch), healSp = spells.find((s) => s.fx.heal && s.fx.dice);
  const addHeal = () => {
    if (heal) { lines.push(`Soignez-vous : ${heal.name} est dans votre sac.`); b.push([`Utiliser : ${heal.name}`, () => { const i = (ch.inventory || []).indexOf(heal.name); if (i >= 0) drinkItem(ch.id, i); }]); }
    else if (healSp) { lines.push(`Soignez-vous avec « ${healSp.name} ».`); b.push([`Lancer ${healSp.name}`, toMap(() => castSpell(healSp.name))]); }
  };

  if (!fight) {
    if (hurt) { addHeal(); lines.push('Vous êtes bien amoché : proposez un repos au groupe, ou une nuit à l\'auberge.'); }
    const npc = G.tokens.find((k) => k.type === 'npc' && npcNear(k, t));
    if (npc) { lines.push(`${npc.name} est juste à côté : allez lui parler.`); if (!G.isMJ) b.push([`Parler à ${npc.name}`, () => talkTo(npc.id)]); }
    const near = (type) => G.tiles.some((x) => x.type === type && Math.max(Math.abs(x.gx - t.gridX), Math.abs(x.gy - t.gridY)) <= 2);
    if (near('chest')) lines.push('Il y a un coffre tout près. Cherchez un piège avant de l\'ouvrir ?');
    if (near('door')) lines.push('Une porte fermée : écoutez derrière avant d\'entrer (SAG, Perception).');
    if (foes.length && foes[0].seen) lines.push(`${foes[0].k.name} est en vue, à ${foes[0].d} cases. Vous pouvez vous cacher, parler, ou frapper les premiers.`);
    const q = questsOf(ch)[0];
    if (q) lines.push(`Quête en cours : ${q.npc.quest.title}.`);
    if (!lines.length) lines.push('Rien ne presse. Fouillez le lieu, écoutez aux portes, ou parlez aux habitants.');
    b.push(['Fouiller', () => aiAsk('Fouiller un lieu')], ['Se cacher', () => aiAsk('Se cacher')]);
    return { t: 'Que peut faire ' + ch.name + ' ?', txt: bullets(lines), b: b.slice(0, 4) };
  }

  if (stuck) return { t: 'Vous êtes ' + stuck.name.toLowerCase(), txt: stuck.txt + '\nTerminez votre tour. Un allié peut vous aider avec un antidote ou un élixir de santé.', b: currentTurnId() === t.id && !G.isMJ ? [['Fin de tour', endTurn]] : [] };
  const mine = currentTurnId() === t.id, acted = hasPlayed(t.id), left = moveLeft(t), range = (ch.weapon && ch.weapon.range) || 1;
  if (!mine) lines.push(`C'est le tour de ${turn ? turn.name : 'quelqu\'un d\'autre'}. Pour le vôtre :`);
  if (!acted) {
    if (hurt) addHeal();
    const seen = foes.filter((f) => f.seen), reach = seen.filter((f) => f.d <= range).sort((a, z) => a.k.hp - z.k.hp)[0];
    // Le sort le plus fort qui atteint quelqu'un ; une zone ne vaut le coup que si elle touche plusieurs ennemis
    const worth = (s) => maxDice(s.fx.dice) * (s.fx.area ? Math.max(0.6, ...seen.map((f) => seen.filter((o) => tokDist(f.k, o.k) <= s.fx.area).length)) : 1);
    const sp = spells.filter((s) => s.fx.dice && !s.fx.heal && seen.some((f) => f.d <= (s.fx.range || SPELL_RANGE))).sort((a, z) => worth(z) - worth(a))[0];
    const hit = ch.weapon ? maxDice(describeDamage(ch.weapon.damage)) + gMod(ch, ch.weapon.stat) : 0;
    const atk = () => { if (!reach) return; lines.push(`Attaquez ${reach.k.name} : il est à portée${reach.k.hp < reach.k.maxHP / 2 ? ' et déjà blessé' : ''}.`); if (mine && !G.isMJ) b.push([`Attaquer ${reach.k.name}`, toMap(() => { const k = tokById(reach.k.id); if (k) tryPlayerAttack(k); })]); };
    const cast = () => { if (!sp) return; lines.push(`Lancez « ${sp.name} » (${sp.fx.dice}${sp.fx.area ? ', touche une zone' : ''}).`); if (mine) b.push([`Lancer ${sp.name}`, toMap(() => castSpell(sp.name))]); };
    if (sp && worth(sp) > hit) { cast(); atk(); } else { atk(); cast(); }
    if (!reach && seen[0]) {
      const need = seen[0].d - range;
      lines.push(need <= left ? `Avancez de ${need} case${need > 1 ? 's' : ''} pour atteindre ${seen[0].k.name}.` : `${seen[0].k.name} est trop loin pour votre arme (${seen[0].d} cases) : sprintez, ou tenez votre position.`);
      if (need > left && mine && !G.isMJ) b.push(['Sprinter', toMap(dash)]);
    }
    if (reach && range > 2 && seen[0].d <= 1) lines.push('Un ennemi est collé à vous : reculez avant de tirer.');
    if (!seen.length) lines.push('Aucun ennemi en vue : avancez, cherchez (SAG, Perception), ou préparez une action.');
  } else lines.push(left ? `Vous avez agi. Il reste ${left} case${left > 1 ? 's' : ''} de déplacement : mettez-vous à l'abri ou à côté d'un allié.` : 'Vous avez agi et bougé.');
  const ab = abilitiesOf(ch).find((a) => usesLeft(ch, a) && (a.act ? acted : a.heal ? hurt : !a.mana && !a.move));
  if (ab) { lines.push(`Capacité disponible : ${ab.name}. ${ab.txt}`); if (mine) b.push([ab.name, () => useAbility(ch.id, ab.name)]); }
  if (mine && acted && !G.isMJ) b.push(['Fin de tour', endTurn]);
  return { t: mine ? `À vous, ${ch.name} !` : 'En attendant votre tour', txt: bullets(lines), b: b.slice(0, 4) };
}
const bullets = (l) => l.map((x) => (/:$/.test(x) ? x : '• ' + x)).join('\n');

/* --------------------------------------------------------------------------
   5. COMPRENDRE LA QUESTION
   -------------------------------------------------------------------------- */

/** Minuscules, sans accents, et à peu près « comme ça se prononce » : eskiver = esquiver. */
const gSound = (w) => w.replace(/ph/g, 'f').replace(/qu|q/g, 'k').replace(/c(?=[aoulrkt])/g, 'k').replace(/eau|au/g, 'o').replace(/ai|ei/g, 'e').replace(/y/g, 'i').replace(/(^|[^c])h/g, '$1').replace(/(.)\1+/g, '$1');
const gWords = (t) => String(t).toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
/** Mots trop courants pour être pris pour une faute de frappe d'un autre. */
const G_COMMON = new Set(gWords('comment combien quand quelle quelles quels quoi pourquoi faire fait faut avec dans pour sans plus mais cette comme peut peux veux voudrais dois doit aller avoir etre suis sont est une les des mon ton son notre votre vous nous elle quelqu quelque chose aussi alors encore bien tout tous toute donner prendre mettre personnage joueur').map(gSound));

/** Distance d'édition limitée : vrai si a et b diffèrent d'au plus `max` lettres. */
function gClose(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= max;
}

/** À quel point le mot `w` de la question correspond au mot-clé `k` : 1 exact, 0,6 faute de frappe, 0 sinon. */
function gWordFit(w, k) {
  if (k.endsWith('$')) return [k, k.slice(0, -1) + 's$', k.slice(0, -1) + 'x$'].includes(w + '$') ? 1 : 0;
  if (w.startsWith(k)) return 1;
  if (k.length < 5 || w.length < k.length - (k.length > 5 ? 1 : 0) || w[0] !== k[0] || G_COMMON.has(w)) return 0;
  if (k.length < 6 && w.length > k.length + 1) return 0;
  const max = k.length >= 9 ? 2 : 1;
  return gClose(w.slice(0, k.length), k, max) || gClose(w.slice(0, k.length + 1), k, max) ? 0.6 : 0;
}

/** Note d'une expression : tous ses mots doivent être dans la question. Les expressions longues gagnent. */
function gPhrase(words, p) {
  if (p.seq && !` ${words.join(' ')} `.includes(` ${p.w.join(' ')} `)) return 0;
  let sum = 0;
  for (const k of p.w) {
    const fit = Math.max(0, ...words.map((w) => (p.exact ? +(w === k || w === k + 's') : gWordFit(w, k))));
    if (!fit && !p.seq) return 0;
    sum += (p.seq ? 1 : fit) * (3 + Math.min(8, k.length));
  }
  return p.weak ? sum * 0.4 : sum;
}

let _guideIdx = null;
/** Mot-clé prêt à comparer : « lancer » devient « lance » ; un mot de moins de 4 lettres doit être exact (marque $). */
const gStem = (w) => gSound(w.replace(/(..[^aeiou]e)r$/, '$1')) + (w.length < 4 ? '$' : '');
const gKey = (p) => ({ w: gWords(p).map(p[0] === '=' || p[0] === '!' ? gSound : gStem), exact: p[0] === '!', seq: p[0] === '=', weak: p[0] === '~' });
const guideIndex = () => _guideIdx || (_guideIdx = [...GUIDE_ACTIONS, ...GUIDE_RULES].map((e) => ({ e, keys: [...e.k.split('|'), e.t].map(gKey) })));

/** Noms du jeu (sorts, objets, classes, races, monstres) cités dans la question. */
function gameNames() {
  const out = [], add = (names, weight, make) => names.forEach((n) => out.push({ n, weight, make }));
  add([...new Set([...G.customSpells.map((s) => s.name), ...Object.keys(SPELL_FX)])], 1.15, spellCard);
  add(Object.keys(CLASSES), 0.9, classCard);
  add(Object.keys(RACES), 0.9, raceCard);
  add([...new Set(Object.keys(RACES).map((r) => r.split(' ')[0]).filter((r) => !RACES[r]))], 0.85, familyCard);
  add([...new Set(Object.values(SHOPS).flatMap((s) => s.items.map((i) => i.name)))], 1.05, itemCard);
  add(MONSTERS_PRESET.map((m) => m.name), 0.7, monsterCard);
  add([...new Set(G.tokens.filter((t) => t.type === 'monster' && !fogHides(t)).map((t) => t.name.replace(/\s*\d+$/, '')))], 0.7, monsterCard);
  return out;
}

function spellCard(name) {
  const c = G.customSpells.find((s) => s.name === name), fx = spellFx(name) || {}, ch = guideChar(), l = [];
  if (c && c.desc) l.push(c.desc);
  l.push(fx.cost ? `Coût : ${fx.cost} mana et un emplacement.` : 'Tour de magie : gratuit, autant que vous voulez.');
  if (fx.dice) l.push(`${fx.heal ? 'Soigne' : 'Dégâts'} : ${fx.dice}${fx.area ? `, sur ${fx.area} case${fx.area > 1 ? 's' : ''} autour de la cible` : ''}.`);
  l.push(`Portée : ${fx.range === 1 ? 'au contact' : (fx.range || SPELL_RANGE) + ' cases'}.`);
  if (fx.save) l.push(`La cible résiste avec ${STAT_LABELS[fx.save] || fx.save}.`);
  if (fx.atk) l.push('Il faut réussir un jet d\'attaque contre la CA.');
  const st = CONDITIONS.find((x) => x.key === (fx.hex || fx.cond));
  if (st) l.push(`Donne l'état « ${st.name} » : ${st.txt}`);
  if (fx.cure) l.push('Retire les mauvais états.');
  const known = ch && ((ch.spells || []).includes(name) || c);
  return { t: name, txt: l.join('\n'), b: known ? [['Lancer ce sort', toMap(() => castSpell(name))]] : [] };
}
function classCard(n) {
  const c = CLASSES[n], ab = ABILITIES.filter((a) => a.cls === n);
  return { t: n, txt: `${c.desc}\nDé de vie d${c.hitDie}.${c.spellcaster ? ` Sorts avec ${STAT_LABELS[c.spellStat]}.` : ''}${ab.length ? '\nDans le jeu : ' + ab.map((a) => `${a.name} (niv. ${a.lvl || 1}) : ${a.txt}`).join(' ') : ''}`, tab: 'classes' };
}
const raceCard = (n) => ({ t: n, txt: `${bonusText(RACES[n].bonus)}. ${RACES[n].desc}`, tab: 'races' });
function familyCard(n) {
  const all = Object.keys(RACES).filter((r) => r.startsWith(n + ' '));
  return { t: n, txt: all.map((r) => `${r} : ${bonusText(RACES[r].bonus)}`).join('\n'), b: all.slice(0, 3).map((r) => [r + ' ?', () => aiReply(raceCard(r))]), tab: 'races' };
}
function itemCard(n) {
  const it = Object.values(SHOPS).flatMap((s) => s.items).find((i) => i.name === n), u = useOf(n), fx = itemEffect(n), g = gearOf(n), ch = guideChar();
  const cond = fx && fx.cond && CONDITIONS.find((c) => c.key === fx.cond);
  const what = u ? u.txt : fx && fx.dice ? `Rend ${fx.dice}d${fx.faces}+${fx.bonus} PV.` : cond ? `Donne l'état « ${cond.name} » : ${cond.txt}` : fx && fx.scroll ? `Lance « ${fx.scroll} » sans mana.` : fx && fx.cure ? 'Retire les mauvais états.' : fx && fx.light ? 'Éclaire autour de vous.'
    : g && g.weapon ? `${describeDamage(g.weapon.damage)} dégâts avec ${STAT_LABELS[g.weapon.stat]}, portée ${g.weapon.range} case${g.weapon.range > 1 ? 's' : ''}.` : g && g.ac ? `CA ${g.ac}${g.dex ? ' + DEX' : ''}.` : g && g.plus ? `+${g.plus} à la CA.` : 'Pas d\'effet automatique : dites au MJ ce que vous en faites.';
  return { t: n, txt: `${what}\nPrix : ${it ? it.price : '?'}.${ch && (ch.inventory || []).includes(n) ? ' Vous en avez dans votre sac.' : ''}`, b: ['shop'] };
}
function monsterCard(n) {
  const m = MONSTERS_PRESET.find((x) => x.name === n) || G.tokens.find((t) => t.type === 'monster' && t.name.replace(/\s*\d+$/, '') === n);
  if (G.isMJ && m) return { t: n, txt: `PV ${m.maxHP || m.hp}, CA ${m.ac}, attaque +${m.attackBonus || m.atk || 0}, dégâts ${m.diceCount || m.dmgNd || 1}d${m.diceFaces || m.dmgDd || 6}.${m.cr ? ` Puissance ${m.cr}.` : ''}` };
  return { t: n, txt: 'Je ne dévoile pas les secrets des monstres. Demandez au MJ ce que votre personnage en sait : c\'est un jet d\'INT.', roll: { stat: 'int', skill: 'Nature, Arcanes ou Religion', t: 'Que sait-on : ' + n } };
}

let _guideLast = null;                    // dernière action conseillée : « oui, lance » y répond

/** Réponse à une question : { t: titre, txt, b: boutons, tab: page des règles, roll: jet proposé }. */
function guideAnswer(question) {
  const raw = gWords(question), words = raw.map(gSound), s = ' ' + raw.join(' ') + ' ';
  if (!words.length) return fallback(question);
  if (/^ (oui|ok|vas y|go|allez|d accord|lance|lance le de|je lance)( |$)/.test(s) && raw.length < 5 && _guideLast) return { run: _guideLast };
  if (/ (que|quoi|qu est ce que|qu est ce qu) .*(faire|fais|fait)( maintenant| ici| la| ce tour| a mon tour| moi)? $| je fais quoi | on fait quoi | quoi faire | (conseil\w*|aide|aidez) (moi|nous)? ?$| je sais pas quoi | (c est|cest) (a )?mon tour | meilleure (action|option) /.test(s) && !/ (si|quand|pour|contre|vie|pv|mana) /.test(s)) return guideNow();
  if (/^ (bonjour|salut|coucou|hello|bonsoir|yo|merci)( \w+)? $/.test(s)) return { t: 'Salut, aventurier !', txt: 'Dites-moi ce que vous voulez tenter, ou choisissez :', b: starters() };
  if (/ (mes|quels|quel|liste) (\w+ )?sorts? /.test(s) && /\bmes\b|j ai|je peux|connais/.test(s) && !/recup|plus de/.test(s)) { const a = mySpells(); if (a) return a; }

  const hits = guideIndex().map(({ e, keys }) => {
    const p = keys.map((k) => gPhrase(words, k)).sort((a, b) => b - a);
    return { e, n: p[0] + 0.15 * (p[1] || 0) };
  });
  gameNames().forEach(({ n, weight, make }) => {
    const k = gWords(n.replace(/\(.*\)/, '')).filter((w) => w.length > 2).map(gStem);
    const p = k.length ? gPhrase(words, { w: k }) : 0;
    if (p) hits.push({ n: p * weight, make: () => make(n), e: { t: n } });
  });
  const best = hits.filter((h) => h.n > 0).sort((a, b) => b.n - a.n), top = best[0];
  if (!top) return fallback(question);
  const also = best.slice(1).filter((h) => h.n >= top.n * 0.72 && h.e.t !== top.e.t).slice(0, 2).map((h) => [h.e.t + ' ?', () => aiReply(h.make ? h.make() : entryCard(h.e))]);
  const a = top.make ? top.make() : entryCard(top.e);
  return { ...a, b: [...(a.b || []), ...also] };
}

/** Réponse d'une ligne de GUIDE_ACTIONS ou GUIDE_RULES, avec les chiffres du personnage. */
function entryCard(e) {
  const ch = guideChar(), l = [];
  if (e.stat) {
    l.push(`Jet : d20 + ${STAT_LABELS[e.stat]} (${e.skill})${e.vs ? `, contre ${e.vs}.` : e.dc ? `, difficulté ${e.dc}.` : '.'}`);
    if (ch && !e.vs) {
      const mod = gMod(ch, e.stat), p = (dc) => Math.max(0, Math.min(100, (21 + mod - dc) * 5)) + ' %';
      l.push(`Vos chances : ${e.dc ? p(e.dc) : `facile ${p(10)}, moyen ${p(15)}, difficile ${p(20)}`}. Un peu plus si vous maîtrisez la compétence.`);
    }
  }
  if (ch && e.skill && raceSkill(ch, e.skill)) l.push(`Votre race maîtrise ${e.skill} : +${ch.profBonus || 2} au jet.`);
  if (e.calc && ch) l.push(e.calc(ch));
  l.push(e.txt);
  if (e.cost) l.push(`En combat : ${e.cost}.`);
  if (e.cond) l.push(e.cond);
  if (e.site) l.push(e.site);
  if (ch && e.cls && e.cls[ch.cls]) l.push(e.cls[ch.cls]);
  const b = [];
  if (e.item && ch) {
    if ((ch.inventory || []).includes(e.item)) b.push([`Utiliser : ${e.item} (+5)`, () => { const i = (ch.inventory || []).indexOf(e.item); if (i >= 0) drinkItem(ch.id, i); }]);
    else l.push(`Utile : ${e.item}, en boutique.`);
  }
  if (e.b) b.push(e.b);
  return { t: e.t, txt: l.join('\n'), b, tab: e.tab, roll: e.stat ? e : null };
}

function mySpells() {
  const ch = guideChar();
  if (!ch) return null;
  const ok = readySpells(ch), all = ch.spells || [];
  if (!all.length) return { t: 'Sorts de ' + ch.name, txt: magicText(ch) };
  return { t: 'Sorts de ' + ch.name, txt: `Utilisables maintenant : ${ok.map((s) => s.name).join(', ') || 'aucun, il faut un repos'}.\nCitez-en un pour savoir ce qu'il fait.`, b: ok.slice(0, 3).map((s) => [s.name + ' ?', () => aiReply(spellCard(s.name))]) };
}

/** Rien de prévu : D&D permet quand même de tout tenter. On aide à choisir le bon jet. */
function fallback() {
  const how = { for: 'En force', dex: 'En agilité', int: 'En réfléchissant', sag: 'En observant', cha: 'En parlant', con: 'En encaissant' };
  return {
    t: 'On peut toujours essayer !',
    txt: 'Je n\'ai pas de règle toute faite pour ça, mais tout se tente à D&D : dites au MJ ce que vous faites et ce que vous espérez. Comment vous y prenez-vous ?',
    b: Object.keys(how).map((k) => [how[k], () => aiReply(entryCard({ t: how[k], stat: k, skill: 'le MJ choisit la compétence', cost: 'une action, en général', txt: 'Décrivez votre idée avec un détail du décor : le MJ peut vous donner l\'avantage.' }))])
  };
}

const starters = () => [['Que faire maintenant ?', () => aiAsk('Que faire maintenant ?')], ['Se cacher', () => aiAsk('Comment me cacher ?')], ['Se soigner', () => aiAsk('Comment me soigner ?')], ['Je débute', () => aiAsk('Je débute, comment jouer ?')]];

/* --------------------------------------------------------------------------
   6. CONVERSATION
   -------------------------------------------------------------------------- */

/** Boutons qu'une règle peut citer par leur nom. */
const GUIDE_BTN = {
  shop: () => allowed('shop') && ['Ouvrir la boutique', () => openShop()],
  inn: () => allowed('shop') && ['Aller à l\'auberge', () => openShop('inn')],
  dash: () => !G.isMJ && G.myChar && currentTurnId() === G.myChar.id && !G.hasActed[G.myChar.id] && ['Sprinter', toMap(dash)]
};

function aiAdd(text, me, title, btns) {
  const box = qs('ai-log'), d = document.createElement('div');
  d.className = 'ai-msg' + (me ? ' me' : '');
  if (title) d.appendChild(document.createElement('b')).textContent = title;
  d.appendChild(document.createElement('span')).textContent = text;
  const row = (btns || []).filter(Boolean);
  if (row.length) {
    const r = d.appendChild(document.createElement('div'));
    r.className = 'ai-btns';
    row.forEach(([label, fn]) => {
      const b = r.appendChild(document.createElement('button'));
      b.type = 'button'; b.className = 'btn-sm'; b.textContent = label; b.onclick = fn;
    });
  }
  box.appendChild(d);
  while (box.children.length > 60) box.firstChild.remove();
  // Une longue réponse se lit depuis le début
  box.scrollTop = me ? box.scrollHeight : Math.min(box.scrollHeight, d.offsetTop - box.offsetTop - 34);
}

function aiReply(a) {
  if (a.run) return guideRoll(a.run);
  const ch = guideChar(), roll = a.roll && ch && canEdit(ch) ? a.roll : null;
  _guideLast = roll;
  const btns = (a.b || []).map((b) => (typeof b === 'string' ? GUIDE_BTN[b]() : b));
  if (roll && raceSkill(ch, roll.skill)) btns.unshift([`Lancer avec maîtrise (${formatModifier(gMod(ch, roll.stat) + (ch.profBonus || 2))})`, () => guideRoll(roll, true)]);
  else if (roll) btns.unshift([`Lancer ${STAT_LABELS[roll.stat]} (${formatModifier(gMod(ch, roll.stat))})`, () => guideRoll(roll)], [`Avec maîtrise (${formatModifier(gMod(ch, roll.stat) + (ch.profBonus || 2))})`, () => guideRoll(roll, true)]);
  if (a.tab) btns.push(['Lire la règle', () => openRules(a.tab)]);
  aiAdd(a.txt, false, a.t, btns);
}

/** Lance le dé proposé et dit ce que vaut le résultat. Le jet est visible de toute la table. */
/** Vrai si la race du héros maîtrise cette compétence (RACE_SKILLS dans data.js). */
const raceSkill = (ch, skill) => Object.entries(RACE_SKILLS).some(([r, l]) => (ch.race === r || ch.race.startsWith(r + ' ')) && l.includes(skill));

function guideRoll(e, prof) {
  const ch = guideChar();
  if (!ch || !canEdit(ch)) return;
  const mod = gMod(ch, e.stat) + (prof ? ch.profBonus || 2 : 0), d = rollDie(20), total = d + mod;
  showDice(total, [d], `${e.t} : d20${formatModifier(mod)}`, d === 20 ? 'crit' : d === 1 ? 'fum' : '', 20);
  log(`🎲 ${ch.name} — ${e.t} (${STAT_LABELS[e.stat]}${prof ? ', maîtrise' : ''}) : ${d}${formatModifier(mod)} = ${total}`, 'sy');
  const say = e.vs ? `La cible lance à son tour : il faut la dépasser.`
    : e.dc ? (total >= e.dc ? 'Réussi !' : `Raté, il fallait ${e.dc}.`)
    : total >= 25 ? 'Exploit : même une tâche presque impossible passe.' : total >= 20 ? 'Très bien : même une tâche difficile passe.' : total >= 15 ? 'Bien : une tâche moyenne passe.' : total >= 10 ? 'Juste : seule une tâche facile passe.' : 'Raté, sauf si c\'était très simple.';
  aiAdd(`${say}${e.dc ? '' : ' Le MJ a le dernier mot.'}`, false, `${e.t} : ${total}`);
}

function aiWelcome() {
  if (!qs('ai-log').children.length) aiAdd('Je connais les règles de Donjons & Dragons et votre fiche. Dites ce que vous voulez tenter, avec vos mots : « je veux passer derrière le garde », « comment ouvrir cette porte ? »', false, 'Votre guide', starters());
}

function aiAsk(q) {
  aiAdd(q, true);
  aiReply(guideAnswer(q));
}

function aiSend() {
  const inp = qs('ai-input'), q = inp.value.trim().slice(0, 300);
  if (!q) return;
  inp.value = '';
  aiAsk(q);
}
